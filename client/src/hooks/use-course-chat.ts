import { useEffect, useState, useCallback, useRef } from 'react';
import { socketService } from '@/lib/socket';
import { useSession } from 'next-auth/react';

export interface ChatMessage {
    id: string | number;
    user: string;
    avatar?: string;
    initials: string;
    time: string;
    text: string;
    color: string;
    userId?: string;
}

export const useCourseChat = (courseId: string, currentUser: any) => {
    const { data: session } = useSession();
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [isConnected, setIsConnected] = useState(false);
    const [viewerCount, setViewerCount] = useState(0);
    const socketRef = useRef<any>(null);

    useEffect(() => {
        if (!courseId || !currentUser || !session) return;

        const token = (session as any).accessToken;
        const socket = socketService.getSocket('/course-chat', token);
        socketRef.current = socket;

        const onConnect = () => {
            setIsConnected(true);
            socket.emit('join-course-chat', { courseId, user: currentUser });
        };

        const onDisconnect = () => {
            setIsConnected(false);
            setViewerCount(0);
        };

        const onNewMessage = (message: ChatMessage) => {
            setMessages(prev => {
                // Prevent duplicate messages if any
                if (prev.some(m => m.id === message.id)) return prev;
                return [...prev, message];
            });
        };

        const onViewerCountUpdated = (count: number) => {
            setViewerCount(count);
        };

        socket.on('connect', onConnect);
        socket.on('disconnect', onDisconnect);
        socket.on('new-course-message', onNewMessage);
        socket.on('viewer-count-updated', onViewerCountUpdated);

        if (socket.connected) {
            onConnect();
        } else {
            socket.connect();
        }

        return () => {
            socket.emit('leave-course-chat', { courseId });
            socket.off('connect', onConnect);
            socket.off('disconnect', onDisconnect);
            socket.off('new-course-message', onNewMessage);
            socket.off('viewer-count-updated', onViewerCountUpdated);
        };
    }, [courseId, currentUser?.id, session]); // Use ID as dependency instead of whole object

    const sendMessage = useCallback((text: string) => {
        if (socketRef.current?.connected && text.trim()) {
            socketRef.current.emit('send-course-message', { courseId, text, user: currentUser });
        }
    }, [courseId, currentUser]);

    return { messages, isConnected, sendMessage, viewerCount };
};
