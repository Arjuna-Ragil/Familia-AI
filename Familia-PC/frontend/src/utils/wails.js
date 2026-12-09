import { Events, Browser, Application } from '@wailsio/runtime';
import * as Handlers from '../../bindings/Familia/internal/handlers/index.js';
import * as LifeCycleService from '../../bindings/Familia/lifecycleservice.js';
import * as WindowService from '../../bindings/Familia/windowservice.js';

// Expose Wails v3 generated bindings under window.go so existing handler/app calls work seamlessly.
if (typeof window !== 'undefined') {
  window.go = window.go || {};
  window.go.handlers = {
    ...(window.go.handlers || {}),
    ...Handlers
  };
  window.go.main = {
    ...(window.go.main || {}),
    App: {
      ...(window.go.main?.App || {}),
      ...LifeCycleService
    },
    WindowService: {
      ...(window.go.main?.WindowService || {}),
      ...WindowService
    }
  };
}

export { Handlers, LifeCycleService, WindowService };

/**
 * Subscribe to a Wails v3 event and unwrap WailsEvent.data automatically.
 * Returns the unsubscribe function.
 */
export function onWailsEvent(eventName, handler) {
  return Events.On(eventName, (ev) => {
    handler?.(ev && typeof ev === 'object' && 'data' in ev ? ev.data : ev);
  });
}

export function emitWailsEvent(eventName, data) {
  return Events.Emit(eventName, data);
}

export function openExternalURL(url) {
  if (!url) return;
  return Browser.OpenURL(url);
}

export function quitWailsApp() {
  return Application.Quit();
}
