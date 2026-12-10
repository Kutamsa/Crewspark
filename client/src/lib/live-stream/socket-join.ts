import type { Socket } from 'socket.io-client';
import { liveLog } from './logger';

export type LiveJoinPayload = {
    streamId: string;
    userId: string;
    username?: string | null;
    avatar?: string;
};

/** Join stream room and re-join after socket reconnect. */
export function bindLiveSocketJoin(
    socket: Socket,
    payload: LiveJoinPayload,
    onConnect?: () => void,
) {
    const emitJoin = () => {
        liveLog('live:join', payload);
        socket.emit('live:join', payload);
        onConnect?.();
    };

    if (socket.connected) emitJoin();

    socket.on('connect', emitJoin);

    return () => {
        socket.off('connect', emitJoin);
        socket.emit('live:leave', { streamId: payload.streamId, userId: payload.userId });
    };
}
