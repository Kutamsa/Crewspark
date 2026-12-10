export type NotificationType =
  | 'chat'
  | 'call'
  | 'live_start'
  | 'live_reminder'
  | 'meeting'
  | 'group_added'
  | 'social_like'
  | 'social_comment'
  | 'social_follow'
  | 'job_alert'
  | 'job_application'
  | 'job_status';

export interface FcmPayload {
  notification: { title: string; body: string };
  data: Record<string, string>;
  ttl: number;
}

export const TTL_MAP: Record<NotificationType, number> = {
  call: 30, // 30 seconds
  chat: 86400, // 1 day
  live_start: 1800, // 30 minutes
  live_reminder: 600, // 10 minutes
  meeting: 3600, // 1 hour
  group_added: 86400, // 1 day
  social_like: 86400, // 1 day
  social_comment: 86400, // 1 day
  social_follow: 86400, // 1 day
  job_alert: 604800, // 1 week
  job_application: 86400, // 1 day
  job_status: 86400, // 1 day
};

export function buildPayload(
  type: NotificationType,
  params: Record<string, string>,
): FcmPayload {
  const templates: Record<
    NotificationType,
    { title: string; body: string; tag: string }
  > = {
    chat: {
      title: params.senderName || 'New Message',
      body: params.message || '',
      tag: `chat-${params.senderId}`,
    },
    call: {
      title: 'Incoming call',
      body: `${params.callerName || 'Someone'} is calling you`,
      tag: `call-${params.callId}`,
    },
    live_start: {
      title: '🔴 Live now',
      body: `${params.hostName || 'Host'} just went live`,
      tag: `live-${params.streamId}`,
    },
    live_reminder: {
      title: 'Starting in 30 min',
      body: `${params.hostName || 'Host'}'s class is soon`,
      tag: `live-reminder-${params.streamId}`,
    },
    meeting: {
      title: 'Meeting invite',
      body: `${params.hostName || 'Host'}: ${params.title || ''}`,
      tag: `meeting-${params.meetingId}`,
    },
    group_added: {
      title: 'Added to a group',
      body: `You joined ${params.groupName || 'group'}`,
      tag: `group-${params.groupId}`,
    },
    social_like: {
      title: params.actorName || 'Someone',
      body: 'liked your post',
      tag: `like-${params.postId}`,
    },
    social_comment: {
      title: params.actorName || 'Someone',
      body: params.comment || 'commented on your post',
      tag: `comment-${params.postId}`,
    },
    social_follow: {
      title: params.actorName || 'Someone',
      body: 'started following you',
      tag: `follow-${params.actorId}`,
    },
    job_alert: {
      title: 'New job match',
      body: params.jobTitle || '',
      tag: `job-${params.jobId}`,
    },
    job_application: {
      title: 'New applicant',
      body: `${params.applicantName || 'Someone'} applied`,
      tag: `apply-${params.jobId}`,
    },
    job_status: {
      title: 'Application update',
      body: params.statusMessage || '',
      tag: `status-${params.applicationId}`,
    },
  };

  const template = templates[type];

  return {
    notification: { title: template.title, body: template.body },
    data: { type, tag: template.tag, ...params },
    ttl: TTL_MAP[type],
  };
}
