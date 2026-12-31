/** Carries a topic typed on the landing page through signing in. Kept for this tab only. */
const KEY = 'samjo:topic';

export const chosenTopic = {
  read: () => {
    try {
      return sessionStorage.getItem(KEY) ?? '';
    } catch {
      return '';
    }
  },
  keep: (topic: string) => {
    try {
      if (topic) sessionStorage.setItem(KEY, topic);
      else sessionStorage.removeItem(KEY);
    } catch {
      // Storage is switched off: the student types the topic again.
    }
  },
};
