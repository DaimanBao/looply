# MEDIA REQUIREMENTS — Looply (Academic Phase 1)

## 1. Scope
Media manages images/video attached to Listings: upload, preview, display, reorder, replace, validation, error handling. Also shared image processing for avatars + message images within each owning module's limits. Listing ownership/status/editing flow: Listing module. Business requirements only, not API/DB/library/storage-provider choices.

## 2. Feature List

| ID | Feature | Requirement |
|---|---|---|
| MEDIA-001 | Upload images | Select/upload 1–5 images/Listing directly; max 10 MiB/image; JPG/JPEG, PNG, WebP. |
| MEDIA-002 | Upload video | Optional, max 1 video/Listing; MP4 or WebM; max 100 MiB + 180 seconds. |
| MEDIA-003 | Delete Media | Owner deletes images/video; at least 1 image must remain on Listing save; clean unused files appropriately. |
| MEDIA-004 | Replace Media | Allow image/video replacement; validate new file; remove old Media only after successful replacement. |
| MEDIA-005 | Preview Media | Preview before save; allow removal, replacement, reordering, cover selection; cancelling edits doesn't affect saved data. |
| MEDIA-006 | View Media | Feed uses thumbnails; detail page higher-quality images; preserve aspect ratio; video plays only on user action, never auto-plays in Feed. |
| MEDIA-007 | Select cover image | Each Listing has 1 cover image; any image selectable; default first; removing cover selects first remaining. |
| MEDIA-008 | Reorder images | Change + save image order; cover selection independent of display order. |
| MEDIA-009 | Validate Media | Frontend preliminary checks; Backend revalidates count, actual format, size, duration (never trust extension); optimize images + create thumbnails; complex video transcoding not required. |
| MEDIA-010 | Handle Media errors | Show progress + clear errors; allow retry; never save failed-upload references; preserve old Media if replacement fails; clean temporary/orphan files. |

## 3. General Rules

- **Images:** Each Listing requires ≥1 and ≤5 valid images; each ≤10 MiB (10.485.760 bytes). Supports JPG/JPEG, PNG, WebP; GIF + HEIC/HEIF not directly supported.
- **Video:** Optional; ≤1 video, 100 MiB (104.857.600 bytes), 180 seconds; supports MP4, WebM. 1 MiB = 1.048.576 bytes; limits apply to input-file bytes; never trust client-declared duration/MIME/size.
- **Optimization:** Auto-optimize/compress images + create Feed thumbnails; preserve aspect ratio without distortion. Valid video need not be transcoded; never auto-play while scrolling Feed.
- **Integrity:** Never create/save Listing without valid uploaded image. Edits cannot save state with no images. Never delete old Media before replacement succeeds.
- **Validation:** Backend independently validates from Frontend + rejects invalid files; explain reason so users can correct/retry.
- **Legacy limits:** When configured limits decrease, existing Listings above the new limit must still load/display and remain editable (text/remove Media); current limits apply only when adding new Media.

## 4. Business Flow

1. User selects images/video from device.
2. Frontend preliminary checks + previews.
3. User adds/removes/replaces, reorders images, selects cover.
4. On save, system uploads + shows progress; Backend revalidates Media.
5. Valid images optimized + thumbnail generated; save valid Media reference on Listing.
6. On failure, show error, allow retry, avoid leftover references/unused files.

## 5. Authorization and Module Integration

- Only signed-in Listing owner can add/delete/replace/reorder Media + select cover on their Listing.
- Guests can view Media attached to public Listings.
- Changing Listing to `HIDDEN` doesn't delete Media. `DELETED` Listing doesn't serve public Media; data needed for Conversation history retained per retention rules.
- When Listing has Conversation, Media edits follow Listing module's warning, confirmation, notification behavior.
- Existing Conversation may show summarized Listing Media; card rules belong to Chat module.

## 6. Approved Lifecycle

- Temporary upload transitions TEMP → ATTACHED or DELETING. LISTING DELETING may have no Listing; ATTACHED always requires valid Listing + matching uploader/owner. Never attach across owners or reattach DELETING.
- Cancelling editor doesn't change saved media. Membership/order/cover/video saved atomically with Listing; cover independent of order + falls back to first remaining image when removed.
- Delete files only after commit; check latest attachment/reference under locks shared with attach; support cleanup retry/idempotency + orphan recovery. DB rollback doesn't roll back filesystem.
- Chat snapshot images have independent object/lifecycle; read access follows Conversation, retention, placeholders in [Chat](CHAT_REQUIREMENTS.md#6-historical-snapshots-and-image-retention--approved). Never delete files referenced by valid history.

Per-flow transaction/lock/rollback/race/tests: [Listing/Media design](../../api/LISTING_MEDIA_DESIGN.md#3-media-lifecycle). FFprobe/FFmpeg approved by user for Backend Video Phase 4; verification results/limits: [INTEGRATION_TESTS](../../archive/INTEGRATION_TESTS.md).

## 7. Out of Scope for Academic Phase 1

No standalone file-management system, direct GIF/HEIC support, Feed autoplay, complex video-transcoding pipeline. Storage/processing libraries per `../../TECH_STACK.md`; add no new provider.

> **Progress tracking:** See [FUNCTIONAL_REQUIREMENTS.md](../FUNCTIONAL_REQUIREMENTS.md). This file describes business requirements only, not implementation status.
