import { useEffect } from 'react';
import { socketService } from '@/lib/socket';

export const useDoubtsSocket = (courseId: string, onNewDoubt: (doubt: any) => void, onNewReply: (data: any) => void) => {
    useEffect(() => {
        if (!courseId) return;

        const socket = socketService.getSocket('/doubts');

        socket.emit('join-course-doubts', { courseId });

        socket.on('new-doubt', onNewDoubt);
        socket.on('new-reply', onNewReply);

        return () => {
            socket.emit('leave-course-doubts', { courseId });
            socket.off('new-doubt');
            socket.off('new-reply');
        };
    }, [courseId, onNewDoubt, onNewReply]);
};
