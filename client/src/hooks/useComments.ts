'use client';

import { useCallback, useRef, useEffect, useState, useMemo } from 'react';
import { useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import apiClient from '@/lib/api-client';
import { socketService } from '@/lib/socket';

export interface CommentAuthor {
  _id: string;
  firstName: string;
  lastName: string;
  avatar?: string;
  username?: string;
}

export interface Comment {
  _id: string;
  postId: string;
  content: string;
  authorId: CommentAuthor;
  parentCommentId: string | null;
  rootCommentId: string | null;
  replyToUserId: CommentAuthor | null;
  depth: number;
  likeCount: number;
  replyCount: number;
  isLiked: boolean;
  isDeleted: boolean;
  isEdited: boolean; // Explicit flag instead of timestamp derivation
  createdAt: string;
  updatedAt: string;
  isLikedByAdmin?: boolean; // Admin special heart
  // Client-side state
  replies?: Comment[];
  repliesLoaded?: boolean;
  repliesLoading?: boolean;
  repliesCursor?: string | null;
}

interface UseCommentsReturn {
  comments: Comment[];
  loading: boolean;
  loadingMore: boolean;
  nextCursor: string | null;
  total: number;
  hasMore: boolean;
  loadMore: () => void;
  postComment: (content: string, parentCommentId?: string, replyToUserId?: string) => Promise<Comment | null>;
  loadReplies: (targetCommentId: string) => Promise<void>;
  toggleLike: (commentId: string) => Promise<void>;
  toggleAdminLike: (commentId: string) => Promise<void>;
  deleteComment: (commentId: string) => Promise<void>;
  editComment: (commentId: string, content: string) => Promise<void>;
  sortBy: string;
  setSortBy: (sort: string) => void;
}

export function useComments(postId: string | null, enabled = true): UseCommentsReturn {
  const [sortBy, setSortBy] = useState('latest');
  const processingLikes = useRef<Set<string>>(new Set());
  const processedComments = useRef<Set<string>>(new Set());
  const queryClient = useQueryClient();
  const { data: session } = useSession() as any;
  const userId = session?.user?.id || session?.user?._id || session?.user?.userId;

  // Helper: update commentCount on ALL ['posts', *] query caches
  const updatePostCommentCount = useCallback((targetPostId: string, delta: number) => {
    const allPostQueries = queryClient.getQueriesData<any>({ queryKey: ['posts'] });
    for (const [key, data] of allPostQueries) {
      if (!data || !data.pages) continue;
      queryClient.setQueryData(key, {
        ...data,
        pages: data.pages.map((page: any[]) =>
          page.map((p: any) =>
            p._id === targetPostId
              ? { ...p, commentCount: Math.max(0, (p.commentCount || 0) + delta) }
              : p
          )
        ),
      });
    }
  }, [queryClient]);

  const queryKey = useMemo(() => ['comments', postId, sortBy, userId], [postId, sortBy, userId]);

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage
  } = useInfiniteQuery({
    queryKey,
    queryFn: async ({ pageParam = null }: { pageParam?: string | null }) => {
      const params: any = { postId, sortBy, limit: 10 };
      if (pageParam) params.cursor = pageParam;
      const res = await apiClient.get('/comments', { params });
      return res.data; // { data: Comment[], nextCursor: string | null, total: number }
    },
    getNextPageParam: (lastPage: any) => lastPage.nextCursor || null,
    enabled: !!postId && enabled && !!userId,
    initialPageParam: null,
  });

  const comments = useMemo(() => data?.pages.flatMap(p => p.data) || [], [data]);
  const loading = isFetching && !isFetchingNextPage;
  const nextCursor = data?.pages[data.pages.length - 1]?.nextCursor || null;
  const total = data?.pages[0]?.total || 0;

  // Seamless wrapper to translate our old `setComments(prev => newList)` flat array mutations
  // directly into the nested React Query Infinite pages cache.
  const setComments = useCallback((updater: (prev: Comment[]) => Comment[]) => {
    queryClient.setQueryData(queryKey, (old: any) => {
      if (!old || !old.pages) return old;
      
      const flatList = old.pages.flatMap((p: any) => p.data);
      const updatedList = updater(flatList);
      
      const sizeDiff = updatedList.length - flatList.length;
      const newPages = [...old.pages];
      let cursorIndex = 0;
      
      for (let i = 0; i < newPages.length; i++) {
        const originalPageSize = old.pages[i].data.length;
        const newPageSize = i === 0 ? originalPageSize + sizeDiff : originalPageSize; 
        
        newPages[i] = {
           ...newPages[i],
           data: updatedList.slice(cursorIndex, cursorIndex + newPageSize)
        };
        cursorIndex += newPageSize;
      }
      return { ...old, pages: newPages };
    });
  }, [queryKey, queryClient]);

  const updateCacheTotal = useCallback((delta: number) => {
    queryClient.setQueryData(queryKey, (old: any) => {
      if (!old || !old.pages || old.pages.length === 0) return old;
      const newPages = [...old.pages];
      newPages[0] = { ...newPages[0], total: (newPages[0].total || 0) + delta };
      return { ...old, pages: newPages };
    });
  }, [queryKey, queryClient]);

  useEffect(() => {
    if (postId && enabled) {
      processedComments.current.clear();
    }
  }, [postId, enabled, sortBy]);

  // Recursively find a comment by ID
  const findCommentRecursive = (list: Comment[], id: string): Comment | null => {
    for (const c of list) {
      if (c._id === id) return c;
      if (c.replies) {
        const found = findCommentRecursive(c.replies, id);
        if (found) return found;
      }
    }
    return null;
  };

  // Real-time: listen for comments actions via socket
  useEffect(() => {
    if (!postId || !enabled) return;
    const socket = socketService.getSocket('/');

    const handleNewComment = (comment: Comment) => {
      if (comment.postId !== postId) return;

      // Deduplicate — ignore if we already processed this comment (e.g. via API response)
      if (processedComments.current.has(comment._id)) return;
      processedComments.current.add(comment._id);

      // Update post feed comment count instantly
      updatePostCommentCount(comment.postId, 1);

      if (comment.parentCommentId === null) {
        // Top-level comment
        setComments(prev => {
          if (prev.some(c => c._id === comment._id)) return prev;
          return [comment, ...prev];
        });
        updateCacheTotal(1);
      } else {
        // Reply — inject into the tree
        setComments(prev => {
          if (findCommentRecursive(prev, comment._id)) return prev;

          const injectReply = (list: Comment[]): Comment[] => {
            return list.map(c => {
              let u = { ...c };
              const isRoot = c._id === comment.rootCommentId;
              const isParent = c._id === comment.parentCommentId;

              if (isParent) {
                if (u.replies?.some(r => r._id === comment._id)) return u;
                u.replies = [...(u.replies || []), comment];
                u.repliesLoaded = true;
                if (isRoot) u.replyCount += 1;
                if (!isRoot) u.replyCount += 1;
                return u;
              }

              if (isRoot && !isParent) u.replyCount += 1;

              if (u.replies) u.replies = injectReply(u.replies);
              return u;
            });
          };

          return injectReply(prev);
        });
      }
    };

    const handleCommentLiked = (data: {
      commentId: string;
      liked: boolean;
      likeCount: number;
      userId: string;
    }) => {
      setComments(prev => {
        const updateLike = (list: Comment[]): Comment[] => {
          return list.map(c => {
            let u = c;
            if (c._id === data.commentId) {
              const isLiked = data.userId === userId ? data.liked : c.isLiked;
              u = {
                ...c,
                isLiked,
                likeCount: data.likeCount,
              };
            }
            if (c.replies) {
              return { ...u, replies: updateLike(c.replies) };
            }
            return u;
          });
        };
        return updateLike(prev);
      });
    };

    const handleCommentAdminLiked = (data: {
      commentId: string;
      isLikedByAdmin: boolean;
    }) => {
      setComments(prev => {
        const updateAdminLike = (list: Comment[]): Comment[] => {
          return list.map(c => {
            let u = c;
            if (c._id === data.commentId) {
              u = {
                ...c,
                isLikedByAdmin: data.isLikedByAdmin,
              };
            }
            if (c.replies) {
              return { ...u, replies: updateAdminLike(c.replies) };
            }
            return u;
          });
        };
        return updateAdminLike(prev);
      });
    };

    const handleCommentDeleted = (data: { commentId: string }) => {
      setComments(prev => {
        const updateDelete = (list: Comment[]): Comment[] => {
          return list.map(c => {
            let u = c;
            if (c._id === data.commentId) {
              u = {
                ...c,
                content: '[deleted]',
                isDeleted: true,
              };
            }
            if (c.replies) {
              return { ...u, replies: updateDelete(c.replies) };
            }
            return u;
          });
        };
        return updateDelete(prev);
      });

      if (postId) updatePostCommentCount(postId, -1);
    };

    const handleCommentEdited = (data: {
      commentId: string;
      content: string;
      updatedAt: string;
      isEdited: boolean;
    }) => {
      setComments(prev => {
        const updateEdit = (list: Comment[]): Comment[] => {
          return list.map(c => {
            let u = c;
            if (c._id === data.commentId) {
              u = {
                ...c,
                content: data.content,
                updatedAt: data.updatedAt,
                isEdited: data.isEdited,
              };
            }
            if (c.replies) {
              return { ...u, replies: updateEdit(c.replies) };
            }
            return u;
          });
        };
        return updateEdit(prev);
      });
    };

    socket.on('comment:new', handleNewComment);
    socket.on('comment:like', handleCommentLiked);
    socket.on('comment:admin-like', handleCommentAdminLiked);
    socket.on('comment:delete', handleCommentDeleted);
    socket.on('comment:edit', handleCommentEdited);

    return () => {
      socket.off('comment:new', handleNewComment);
      socket.off('comment:like', handleCommentLiked);
      socket.off('comment:admin-like', handleCommentAdminLiked);
      socket.off('comment:delete', handleCommentDeleted);
      socket.off('comment:edit', handleCommentEdited);
    };
  }, [postId, enabled, updatePostCommentCount, setComments, updateCacheTotal, userId]);

  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const postComment = useCallback(async (
    content: string,
    parentCommentId?: string,
    replyToUserId?: string,
  ): Promise<Comment | null> => {
    if (!postId) return null;
    try {
      const res = await apiClient.post('/comments', {
        postId,
        content,
        parentCommentId: parentCommentId || undefined,
        replyToUserId: replyToUserId || undefined,
      });
      const newComment: Comment = res.data;

      // Register to prevent the socket event from double-processing this comment
      if (processedComments.current.has(newComment._id)) return newComment;
      processedComments.current.add(newComment._id);

      // Instantly update the post feed comment count
      updatePostCommentCount(postId, 1);

      if (!parentCommentId) {
        setComments(prev => {
          if (prev.some(c => c._id === newComment._id)) return prev;
          return [{ ...newComment, replies: [], repliesLoaded: true, replyCount: 0 }, ...prev];
        });
        updateCacheTotal(1);
      } else {
        setComments(prev => {
          if (findCommentRecursive(prev, newComment._id)) return prev;

          const injectReply = (list: Comment[]): Comment[] => {
            return list.map(c => {
              let u = { ...c };
              const isRoot = c._id === newComment.rootCommentId;
              const isParent = c._id === parentCommentId;

              if (isRoot) u.replyCount += 1;
              if (isParent && !isRoot) u.replyCount += 1;

              if (isParent) {
                if (u.replies?.some(r => r._id === newComment._id)) return u;
                u.replies = [...(u.replies || []), newComment];
                u.repliesLoaded = true;
                return u;
              }

              if (u.replies) u.replies = injectReply(u.replies);
              return u;
            });
          };
          return injectReply(prev);
        });
      }

      return newComment;
    } catch (err) {
      console.error('Failed to post:', err);
      return null;
    }
  }, [postId, updatePostCommentCount, setComments, updateCacheTotal]);

  const loadReplies = useCallback(async (targetCommentId: string) => {
    const target = findCommentRecursive(comments, targetCommentId);
    if (!target || target.repliesLoading) return;

    const setLoadingState = (list: Comment[]): Comment[] => {
      return list.map(c => {
        if (c._id === targetCommentId) return { ...c, repliesLoading: true };
        if (c.replies) return { ...c, replies: setLoadingState(c.replies) };
        return c;
      });
    };
    setComments(prev => setLoadingState(prev));

    try {
      const rootId = target.rootCommentId || target._id;
      const cursor = target.repliesCursor;
      const params: any = { rootCommentId: rootId, limit: 10 };
      if (cursor) params.cursor = cursor;

      const res = await apiClient.get('/comments/replies', { params });
      const { data: replies, nextCursor: nc } = res.data;

      const updateTreeWithReplies = (list: Comment[]): Comment[] => {
        return list.map(c => {
          if (c._id === rootId) {
            const allReplies = [...(c.replies || []), ...(replies || [])];
            const map = new Map<string, Comment>();
            allReplies.forEach(r => map.set(r._id, { ...r, replies: r.replies || [] }));

            const treeRoot: Comment[] = [];
            allReplies.forEach(r => {
              const node = map.get(r._id)!;
              if (r.parentCommentId === rootId) {
                if (!treeRoot.some(e => e._id === r._id)) treeRoot.push(node);
              } else if (r.parentCommentId && map.has(r.parentCommentId)) {
                const p = map.get(r.parentCommentId)!;
                if (!p.replies) p.replies = [];
                if (!p.replies.some(e => e._id === r._id)) p.replies.push(node);
              } else {
                if (!treeRoot.some(e => e._id === r._id)) treeRoot.push(node);
              }
            });

            return {
              ...c,
              replies: treeRoot,
              repliesLoaded: true,
              repliesLoading: false,
              repliesCursor: nc,
            };
          }
          if (c.replies) return { ...c, replies: updateTreeWithReplies(c.replies) };
          return c;
        });
      };
      setComments(prev => updateTreeWithReplies(prev));
    } catch (err) {
      console.error(err);
      const clearLoading = (list: Comment[]): Comment[] => {
        return list.map(c => {
          if (c._id === targetCommentId) return { ...c, repliesLoading: false };
          if (c.replies) return { ...c, replies: clearLoading(c.replies) };
          return c;
        });
      };
      setComments(prev => clearLoading(prev));
    }
  }, [comments, setComments]);

  const toggleLike = useCallback(async (id: string) => {
    if (processingLikes.current.has(id)) return;

    // Snapshot of current data to identify if we should revert or toggle
    let originalIsLiked = false;

    const performUpdate = (list: Comment[], targetId: string, forceValue?: boolean): Comment[] => {
      return list.map(c => {
        let u = c;
        if (c._id === targetId) {
          originalIsLiked = c.isLiked;
          const newIsLiked = forceValue !== undefined ? forceValue : !c.isLiked;
          const diff = newIsLiked ? 1 : -1;
          u = { 
            ...c, 
            isLiked: newIsLiked, 
            likeCount: Math.max(0, (c.likeCount || 0) + (newIsLiked === c.isLiked ? 0 : diff))
          };
        }
        if (c.replies) return { ...u, replies: performUpdate(c.replies, targetId, forceValue) };
        return u;
      });
    };

    processingLikes.current.add(id);
    setComments(prev => performUpdate(prev, id));

    try {
      await apiClient.post(`/comments/${id}/like`);
    } catch (err) {
      console.warn('Comment like failed, reverting state');
      // Revert to original state
      setComments(prev => performUpdate(prev, id, originalIsLiked));
    } finally {
      processingLikes.current.delete(id);
    }
  }, [setComments]);

  const toggleAdminLike = useCallback(async (id: string) => {
    if (processingLikes.current.has(`admin-${id}`)) return;

    const updateAdminLike = (list: Comment[], optimisticVal: boolean | null): Comment[] => {
      return list.map(c => {
        let u = c;
        if (c._id === id) {
          u = { ...c, isLikedByAdmin: optimisticVal !== null ? optimisticVal : !c.isLikedByAdmin };
        }
        if (c.replies) return { ...u, replies: updateAdminLike(c.replies, optimisticVal) };
        return u;
      });
    };

    processingLikes.current.add(`admin-${id}`);
    setComments(prev => updateAdminLike(prev, null)); // toggles

    try {
      const res = await apiClient.post(`/comments/${id}/admin-like`);
      // Affirm specific backend state just in case
      setComments(prev => updateAdminLike(prev, res.data.isLikedByAdmin));
    } catch (err) {
      console.warn('Admin like failed, reverting state');
      setComments(prev => updateAdminLike(prev, null)); // toggles back
    } finally {
      processingLikes.current.delete(`admin-${id}`);
    }
  }, [setComments]);

  const deleteComment = useCallback(async (id: string) => {
    try {
      await apiClient.delete(`/comments/${id}`);

      const update = (list: Comment[]): Comment[] => list.map(c => {
        let u = c;
        if (c._id === id) u = { ...c, content: '[deleted]', isDeleted: true };
        if (c.replies) return { ...u, replies: update(c.replies) };
        return u;
      });
      setComments(prev => update(prev));

      // Instantly decrement the post feed comment count
      if (postId) updatePostCommentCount(postId, -1);
    } catch (err) { console.error(err); }
  }, [postId, updatePostCommentCount, setComments]);

  const editComment = useCallback(async (id: string, content: string) => {
    try {
      const res = await apiClient.patch(`/comments/${id}`, { content });
      const update = (list: Comment[]): Comment[] => list.map(c => {
        let u = c;
        if (c._id === id) u = { ...c, content: res.data.content, updatedAt: res.data.updatedAt, isEdited: res.data.isEdited };
        if (c.replies) return { ...u, replies: update(c.replies) };
        return u;
      });
      setComments(prev => update(prev));
    } catch (err) { console.error(err); }
  }, [setComments]);

  return {
    comments, loading, loadingMore: isFetchingNextPage, nextCursor, total, hasMore: nextCursor !== null,
    loadMore, postComment, loadReplies, toggleLike, toggleAdminLike, deleteComment, editComment,
    sortBy, setSortBy,
  };
}
