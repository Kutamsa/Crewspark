import React from 'react';
import { toast } from 'sonner';
import { IncomingCallToast } from '@/components/ui/IncomingCallToast';

interface NotificationData {
  type: string;
  senderId?: string;
  senderAvatar?: string;
  deepLink?: string;
  [key: string]: string | undefined;
}

export function showInAppToast(payload: any, router: any): void {
  const title = payload.notification?.title || payload.data?.title || 'CrewSpark';
  const body = payload.notification?.body || payload.data?.body || '';
  const data = (payload.data || {}) as NotificationData;

  // Resolve deep link route
  let deepLink = data.deepLink;
  if (!deepLink) {
    switch (data.type) {
      case 'chat':
        deepLink = `/dashboard/messages/${data.senderId || data.chatId || ''}`;
        break;
      case 'call':
        deepLink = `/dashboard/messages?call=${data.callId || ''}`;
        break;
      case 'live':
        deepLink = `/dashboard/meet`;
        break;
      case 'meeting':
        deepLink = `/dashboard/meet`;
        break;
      case 'job_alert':
        deepLink = `/dashboard/jobs`;
        break;
      case 'group_added':
        deepLink = `/dashboard/communities/${data.groupId || ''}`;
        break;
      case 'social':
        deepLink = `/dashboard/notifications`;
        break;
      default:
        deepLink = '/dashboard/notifications';
    }
  }

  if (data.type === 'call') {
    toast.custom(
      (t) => <IncomingCallToast data={{ ...data, title, body, deepLink }} t={t} router={router} />,
      {
        duration: Infinity,
        position: 'top-center',
        id: data.tag || data.callId || 'incoming-call',
      }
    );
    return;
  }

  toast.custom(
    (t) => (
      <div
        className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[#0f0f0f] border border-white/10 shadow-lg backdrop-blur-sm max-w-sm w-full cursor-pointer hover:bg-neutral-900 transition-colors"
        onClick={() => {
          toast.dismiss(t);
          if (deepLink) {
            router.push(deepLink);
          }
        }}
      >
        <div className="flex-shrink-0 w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center text-white text-xs font-semibold overflow-hidden">
          {data.senderAvatar ? (
            <img src={data.senderAvatar} alt="" className="w-full h-full object-cover" />
          ) : (
            <span>🔔</span>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-white truncate">{title}</p>
          <p className="text-xs text-white/60 truncate mt-0.5">{body}</p>
        </div>
      </div>
    ),
    {
      duration: 4000,
      position: 'top-right',
      id: data.tag || data.type, // Prevents duplicate toasts for same tag
    }
  );
}
