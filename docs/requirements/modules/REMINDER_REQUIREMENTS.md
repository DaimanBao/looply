# Reminder Module — Functional Requirements (Looply, Academic Phase 1)

## 1. Purpose and Scope
Remind signed-in users to add missing profile info without requiring completion, blocking features, or causing annoyance. Reminder doesn't replace mandatory verification conditions for individual features.

## 2. Feature List
| ID | Feature | Requirement |
|---|---|---|
| REM-001 | Check profile | At start of signed-in session, check phone, email, province/city; show no card if all complete. |
| REM-002 | Remind about phone | Remind if no verified phone; link to phone update/verification flow. |
| REM-003 | Remind about email | Remind if no verified email; link to email update/verification flow using OTP. |
| REM-004 | Remind about location | Remind if no province/city set; link to profile location update section. |
| REM-005 | Display reminder | Combine missing items into one small card without blocking interface; show at most once per session. |
| REM-006 | Dismiss | Allow closing or selecting "Để sau"; don't remind again in same session; later session may remind if still missing. |
| REM-007 | Navigate to completion | Open correct profile update section; after successful update, omit corresponding item at next check. |

## 3. Business Rules
- **Remind only about:** unverified phone, unverified email, missing province/city.
- **Do not remind about:** avatar, username, fields outside this scope.
- Applies only to signed-in users; never show to guests.
- Show card at most once per session; combine all missing items, never separate popups.
- Users may dismiss without restricting Looply; dismissal doesn't change profile data + needn't be stored permanently.
- Later session may remind again if info remains missing; successfully added/verified info no longer included.
- Phone/email updates follow Auth/User OTP verification flows; Reminder only checks, reminds, navigates, never updates profiles itself.
- Never create Notification events or send email/SMS/push solely for profile completion reminders.
- Never repeat reminders on page navigation. If another feature has own mandatory condition, feature checks it independently of Reminder.

## 4. General Flow
1. User signs in + starts session.
2. Check three items: verified phone, verified email, province/city.
3. If anything missing, show one card listing missing items.
4. User chooses update (navigate to User/Auth) or dismiss for current session.
5. At next check, remind only about items still missing.

## 5. Out of Scope for Academic Phase 1
No avatar reminders, mandatory profile completion, email/SMS/push reminder campaigns, blocking popups, complex reminder scheduling config.

> **Progress tracking:** See [FUNCTIONAL_REQUIREMENTS.md](../FUNCTIONAL_REQUIREMENTS.md). This file describes business requirements only, not implementation status.
