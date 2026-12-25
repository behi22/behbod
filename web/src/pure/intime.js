// A job, given up waiting for after `ms`. The job itself goes on: a slow file still arrives.
export const inTime = (job, ms = 30000) => {
  let clock;
  return Promise.race([job, new Promise((_, no) => { clock = setTimeout(no, ms, Object.assign(new Error('no answer in time'), { late: true })); })]).finally(() => clearTimeout(clock));
};
