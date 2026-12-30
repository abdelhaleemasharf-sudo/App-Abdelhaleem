import * as TaskManager from 'expo-task-manager';
import * as BackgroundTask from 'expo-background-task';
import { check } from './store';

export const TASK = 'check-channels';

TaskManager.defineTask(TASK, async () => {
  try {
    await check();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});
