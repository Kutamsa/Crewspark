import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Phone, PhoneOff, Video, User } from 'lucide-react';
import { motion } from 'framer-motion';
import { globalAudioManager } from '@/lib/audioManager';

interface IncomingCallToastProps {
    data: any;
    t: string | number;
    router: any;
    onAccept?: () => void;
    onDecline?: () => void;
}

export function IncomingCallToast({ data, t, router, onAccept, onDecline }: IncomingCallToastProps) {
    useEffect(() => {
        // Play ringtone via global manager
        globalAudioManager.play();
        
        return () => {
            // Stop ringtone when toast is dismissed/unmounted
            globalAudioManager.stopAndDestroy();
        };
    }, []);

    const handleAccept = () => {
        toast.dismiss(t);
        if (onAccept) {
            onAccept();
        }
        const deepLink = data.deepLink || `/dashboard/messages?call=${data.callId || ''}`;
        router.push(deepLink);
    };

    const handleDecline = () => {
        toast.dismiss(t);
        if (onDecline) {
            onDecline();
        }
    };

    const isVideo = data.title?.toLowerCase().includes('video');

    return (
        <motion.div 
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="flex flex-col w-[320px] bg-[#1a1b26] rounded-2xl shadow-2xl border border-white/10 overflow-hidden pointer-events-auto mx-auto"
        >
            {/* Audio handled by globalAudioManager */}

            <div className="flex flex-col items-center pt-8 pb-6 px-6 relative overflow-hidden">
                {/* Background pulse effect */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[200px] h-[200px] bg-indigo-500/20 rounded-full blur-3xl animate-pulse" />
                
                {/* Avatar with ring animation */}
                <div className="relative mb-4">
                    <div className="absolute -inset-4 border-2 border-indigo-500/30 rounded-full animate-[ping_2s_cubic-bezier(0,0,0.2,1)_infinite]" />
                    <div className="absolute -inset-2 border-2 border-indigo-500/50 rounded-full animate-[ping_2s_cubic-bezier(0,0,0.2,1)_infinite_0.5s]" />
                    
                    <div className="relative w-20 h-20 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-600 p-[2px] z-10">
                        <div className="w-full h-full bg-[#1a1b26] rounded-full overflow-hidden flex items-center justify-center">
                            {data.callerAvatar ? (
                                <img src={data.callerAvatar} alt={data.callerName} className="w-full h-full object-cover" />
                            ) : (
                                <User className="w-8 h-8 text-white/50" />
                            )}
                        </div>
                    </div>
                </div>

                <h3 className="text-xl font-bold text-white text-center mb-1 truncate w-full">
                    {data.callerName || 'Someone'}
                </h3>
                <p className="text-sm text-white/60 text-center flex items-center justify-center gap-1.5">
                    {isVideo ? <Video className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
                    {data.title || 'Incoming Call'}
                </p>
            </div>

            <div className="flex items-center justify-center gap-8 pb-6 pt-2 z-10 bg-gradient-to-t from-[#1a1b26] to-transparent">
                <button
                    onClick={handleDecline}
                    className="flex flex-col items-center gap-2 group"
                >
                    <div className="w-14 h-14 rounded-full bg-red-500 flex items-center justify-center text-white shadow-[0_0_15px_rgba(239,68,68,0.3)] group-hover:scale-110 group-active:scale-95 transition-all">
                        <PhoneOff className="w-6 h-6 ml-1" />
                    </div>
                    <span className="text-xs font-medium text-white/70">Decline</span>
                </button>

                <button
                    onClick={handleAccept}
                    className="flex flex-col items-center gap-2 group"
                >
                    <div className="w-14 h-14 rounded-full bg-green-500 flex items-center justify-center text-white shadow-[0_0_15px_rgba(34,197,94,0.3)] group-hover:scale-110 group-active:scale-95 transition-all animate-bounce">
                        {isVideo ? <Video className="w-6 h-6" /> : <Phone className="w-6 h-6" />}
                    </div>
                    <span className="text-xs font-medium text-white/70">Accept</span>
                </button>
            </div>
        </motion.div>
    );
}
