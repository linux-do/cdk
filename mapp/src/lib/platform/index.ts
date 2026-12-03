import {createCommunityPlatform} from './community';
import {createPreviewPlatform} from './preview';
import type {AppPlatform} from './types';

export function createPlatform(): AppPlatform {
  return import.meta.env.DEV && !('miniApp' in window)
    ? createPreviewPlatform()
    : createCommunityPlatform();
}
