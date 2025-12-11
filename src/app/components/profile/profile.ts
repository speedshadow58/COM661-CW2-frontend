import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, NavigationEnd } from '@angular/router';
import { WebService } from '../../services/web-service';
import { NotificationService } from '../../services/notification.service';
import { Subject, takeUntil, take, filter } from 'rxjs';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, RouterLink],
  templateUrl: './profile.html',
  styleUrls: ['./profile.css']
})
export class Profile implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  // State
  isLoggedIn = false;
  currentTab: 'profile' | 'reviews' = 'profile';
  
  // Auth Forms
  loginForm: FormGroup;
  registerForm: FormGroup;
  editForm: FormGroup;
  showRegister = false;

  // User Data
  currentUser: any = null;
  userReviews: any[] = [];
  totalReviews = 0;
  currentReviewPage = 1;
  totalReviewPages = 1;
  editingReviewId: string | null = null;
  editReview = { comment: '', rating: 50 };

  // Loading/Error States
  loading = false;
  reviewsLoading = false;

  constructor(
    private fb: FormBuilder,
    private webService: WebService,
    public notificationService: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.loginForm = this.fb.group({
      username: ['', [Validators.required, Validators.minLength(3)]],
      password: ['', [Validators.required, Validators.minLength(6)]]
    });

    this.registerForm = this.fb.group({
      username: ['', [Validators.required, Validators.minLength(3)]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', [Validators.required]],
      email: ['', [Validators.email]],
      role: ['user', Validators.required]
    }, { validators: this.passwordMatchValidator });

    this.editForm = this.fb.group({
      username: [''],
      email: [''],
      currentPassword: [''],
      newPassword: ['', Validators.minLength(6)],
      confirmPassword: ['']
    });
  }

  passwordMatchValidator(group: FormGroup) {
    const password = group.get('password')?.value;
    const confirmPassword = group.get('confirmPassword')?.value;
    if (password !== confirmPassword) {
      group.get('confirmPassword')?.setErrors({ mismatch: true });
      return { mismatch: true };
    }
    return null;
  }

  ngOnInit() {
    this.isLoggedIn = !!this.webService.getToken();
    if (this.isLoggedIn) {
      this.loadUserProfile();
      this.loadUserReviews();
    }

    // Reload reviews when navigating back to this page
    this.router.events
      .pipe(
        filter(event => event instanceof NavigationEnd),
        filter((event: any) => event.urlAfterRedirects.includes('/profile')),
        takeUntil(this.destroy$)
      )
      .subscribe(() => {
        if (this.isLoggedIn) {
          this.loadUserReviews();
        }
      });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // =========================================================
  // AUTHENTICATION
  // =========================================================

  onLogin() {
    if (this.loginForm.invalid) {
      this.notificationService.error('Please fill all fields correctly');
      return;
    }

    this.loading = true;

    this.webService.login(this.loginForm.value.username, this.loginForm.value.password)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          // Token is already stored by WebService.login() via tap operator
          this.isLoggedIn = true;
          this.currentUser = null;
          this.loginForm.reset();
          this.showRegister = false;
          this.loading = false;
          this.notificationService.success('Login successful!');
          this.loadUserProfile();
          this.loadUserReviews();
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.loading = false;
          this.notificationService.error(err.error?.message || 'Login failed. Please check your credentials.');
          this.cdr.detectChanges();
        }
      });
  }

  onRegister() {
    if (this.registerForm.invalid) {
      this.notificationService.error('Please fill all fields correctly and ensure passwords match');
      return;
    }

    this.loading = true;

    this.webService.register(this.registerForm.value.username, this.registerForm.value.password, this.registerForm.value.role)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.loading = false;
          this.notificationService.success('Registration successful! Please log in.');
          this.registerForm.reset();
          this.showRegister = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.loading = false;
          this.notificationService.error(err.error?.message || 'Registration failed');
          this.cdr.detectChanges();
        }
      });
  }

  onLogout() {
    this.webService.clearToken();
    this.isLoggedIn = false;
    this.currentUser = null;
    this.userReviews = [];
    this.currentTab = 'profile';
    this.notificationService.info('You have been logged out');
    this.router.navigate(['/home']);
    this.cdr.detectChanges();
  }

  // =========================================================
  // PROFILE MANAGEMENT
  // =========================================================

  loadUserProfile() {
    this.loading = true;
    this.webService.getCurrentUser()
      .pipe(take(1))
      .subscribe({
        next: (user) => {
          this.currentUser = user;
          this.editForm.patchValue({ email: user?.email || '' });
          this.loading = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.loading = false;
          this.notificationService.error('Failed to load user profile');
          this.cdr.detectChanges();
        }
      });
  }

  onUpdateProfile() {
    if (this.editForm.invalid) {
      this.notificationService.error('Please fill all fields correctly');
      return;
    }

    const { username, email, currentPassword, newPassword, confirmPassword } = this.editForm.value;

    // Validation
    if (newPassword && !currentPassword) {
      this.notificationService.error('Please enter current password to change password');
      return;
    }

    if (newPassword && newPassword !== confirmPassword) {
      this.notificationService.error('New passwords do not match');
      return;
    }

    this.loading = true;

    this.webService.updateUserProfile(undefined, email, currentPassword, newPassword)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.loading = false;
          this.currentUser = { ...this.currentUser, email };
          this.editForm.patchValue({ currentPassword: '', newPassword: '', confirmPassword: '' });
          this.notificationService.success(res.message || 'Profile updated successfully');
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.loading = false;
          this.notificationService.error(err.error?.message || 'Failed to update profile');
          this.cdr.detectChanges();
        }
      });
  }

  onDeleteAccount() {
    if (!confirm('Are you sure you want to delete your account? This action cannot be undone.')) {
      return;
    }
    this.webService.deleteCurrentUser()
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.notificationService.success('Your account was deleted.');
          // Clear auth locally
          this.webService.logout();
          this.currentUser = null as any;
          this.isLoggedIn = false;
          // Navigate to home
          this.router.navigate(['/home']);
        },
        error: (err) => {
          this.notificationService.error(err?.error?.error || 'Failed to delete account');
        }
      });
  }

  // =========================================================
  // USER REVIEWS
  // =========================================================

  loadUserReviews(page: number = 1) {
    this.reviewsLoading = true;
    this.webService.getUserReviews(page)
      .pipe(take(1))
      .subscribe({
        next: (res) => {
          // Full response from API: { data: [...], pagination: {...} }
          this.userReviews = res?.data || [];
          this.currentReviewPage = res?.pagination?.page || page || 1;
          this.totalReviewPages = res?.pagination?.total_pages || 1;
          this.totalReviews = res?.pagination?.total_results || 0;
          this.reviewsLoading = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.reviewsLoading = false;
          this.notificationService.error('Failed to load your reviews');
          this.cdr.detectChanges();
        }
      });
  }

  goToReviewPage(page: number) {
    if (page < 1 || page > this.totalReviewPages) return;
    this.loadUserReviews(page);
  }

  deleteReview(reviewId: string, appid: number) {
    if (!confirm('Are you sure you want to delete this review?')) return;

    this.webService.deleteReview(appid, reviewId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.notificationService.success('Review deleted successfully');
          this.loadUserReviews(this.currentReviewPage);
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.notificationService.error('Failed to delete review');
          this.cdr.detectChanges();
        }
      });
  }

  startEditReview(review: any) {
    this.editingReviewId = review.review_id;
    this.editReview = {
      comment: review.comment || '',
      rating: review.rating ?? 50
    };
  }

  cancelEditReview() {
    this.editingReviewId = null;
    this.editReview = { comment: '', rating: 50 };
  }

  saveEditReview(appid: number, reviewId: string) {
    const trimmedComment = this.editReview.comment.trim();
    const ratingValue = Number(this.editReview.rating);

    if (!trimmedComment) {
      this.notificationService.error('Comment cannot be empty');
      return;
    }
    if (Number.isNaN(ratingValue) || ratingValue < 0 || ratingValue > 100) {
      this.notificationService.error('Rating must be between 0 and 100');
      return;
    }

    this.webService.updateReview(appid, reviewId, {
      comment: trimmedComment,
      rating: ratingValue
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.notificationService.success('Review updated successfully');
          this.cancelEditReview();
          this.loadUserReviews(this.currentReviewPage);
          this.cdr.detectChanges();
        },
        error: () => {
          this.notificationService.error('Failed to update review');
          this.cdr.detectChanges();
        }
      });
  }

  // =========================================================
  // HELPERS
  // =========================================================

  // Notification service handles all messages

  toggleRegisterForm() {
    this.showRegister = !this.showRegister;
  }
}
