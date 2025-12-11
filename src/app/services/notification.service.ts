import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

export interface Notification {
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
  id: number;
}

@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  private notifications$ = new BehaviorSubject<Notification[]>([]);
  private nextId = 0;
  private defaultDuration = 4000;

  constructor() {}

  /**
   * Get all active notifications as an observable
   */
  getNotifications(): Observable<Notification[]> {
    return this.notifications$.asObservable();
  }

  /**
   * Show a success notification
   */
  success(message: string, duration: number = this.defaultDuration) {
    this.add(message, 'success', duration);
  }

  /**
   * Show an error notification
   */
  error(message: string, duration: number = this.defaultDuration) {
    this.add(message, 'error', duration);
  }

  /**
   * Show an info notification
   */
  info(message: string, duration: number = this.defaultDuration) {
    this.add(message, 'info', duration);
  }

  /**
   * Show a warning notification
   */
  warning(message: string, duration: number = this.defaultDuration) {
    this.add(message, 'warning', duration);
  }

  /**
   * Add a notification and auto-remove after duration
   */
  private add(message: string, type: 'success' | 'error' | 'info' | 'warning', duration: number) {
    const id = this.nextId++;
    const notification: Notification = { message, type, id };
    
    const current = this.notifications$.value;
    this.notifications$.next([...current, notification]);

    if (duration > 0) {
      setTimeout(() => this.remove(id), duration);
    }
  }

  /**
   * Remove a notification by id
   */
  remove(id: number) {
    const current = this.notifications$.value;
    this.notifications$.next(current.filter(n => n.id !== id));
  }

  /**
   * Clear all notifications
   */
  clear() {
    this.notifications$.next([]);
  }
}
