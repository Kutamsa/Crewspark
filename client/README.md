# CrewSpark Freelance Web (`apps/freelance-web`)

The official web frontend for the **CrewSpark Freelance Marketplace & Workroom Platform**. Built as a high-performance Next.js 16 application (App Router, Turbopack, React 19), this application powers the end-to-end freelance ecosystem — connecting clients and verified freelancers through gig discovery, project bidding, secure escrow milestone payments, collaborative real-time workrooms, live videoings with voice activity detection, and in-browser code collaboration.

---

## Table of Contents

1. [Architecture & System Design](#architecture--system-design)
2. [Technology Stack](#technology-stack)
3. [Unified Account & Dual Workspace System](#unified-account--dual-workspace-system)
4. [Routing & Page Breakdown](#routing--page-breakdown)
   - [Public & Discovery Surfaces](#public--discovery-surfaces)
   - [Authentication & Onboarding](#authentication--onboarding)
   - [Client Workspace (`/client/*`)](#client-workspace-client)
   - [Seller / Freelancer Workspace (`/seller/*`)](#seller--freelancer-workspace-seller)
   - [The Collaborative Workroom (`/workroom/[orderId]`)](#the-collaborative-workroom-workroomorderid)
   - [In-Browser Code Playground / Snippet Editor](#in-browser-code-playground--snippet-editor)
5. [State Management & Data Layer](#state-management--data-layer)
6. [Real-Time Infrastructure (Socket.io & WebRTC)](#real-time-infrastructure-socketio--webrtc)
7. [Escrow Payments & Financial Lifecycle](#escrow-payments--financial-lifecycle)
8. [File & Media Delivery Pipeline](#file--media-delivery-pipeline)
9. [Security, Authentication & Middleware](#security-authentication--middleware)
10. [Directory Structure](#directory-structure)
11. [Configuration & Environment Variables](#configuration--environment-variables)
12. [Scripts & Local Development](#scripts--local-development)

---

## Architecture & System Design

`freelance-web` runs as a standalone Next.js 16 service within the CrewSpark monorepo. It operates on port `3001` and interfaces directly with the CrewSpark backend API and Socket server running on port `4000`.

```
                    ┌──────────────────────────────────────────────┐
                    │               Client Browser                 │
                    └───────┬──────────────────────────────┬───────┘
                            │                              │
                 Next.js 16 App Router            WebRTC / Sockets
                 (Port 3001 / Standalone)                  │
                            │                              │
     ┌──────────────────────┼──────────────────────┐       │
     │                      │                      │       │
Middleware (proxy.ts)  NextAuth Handler   Turbopack Rewrites│
(RBAC & Workspaces)   (Session / Cookies)  (/api/*, /socket.io)
     │                      │                      │       │
     └──────────────────────┼──────────────────────┘       │
                            ▼                              ▼
                    ┌──────────────────────────────────────────────┐
                    │             Backend Core Service             │
                    │        (Port 4000 / Express + MongoDB)       │
                    └───────┬──────────────────────────────┬───────┘
                            │                              │
                            ▼                              ▼
                 ┌────────────────────┐          ┌────────────────────┐
                 │ Cloudinary / Mux   │          │ Razorpay Escrow    │
                 │ Direct Upload API  │          │ Payment Gateway    │
                 └────────────────────┘          └────────────────────┘
```

### Key Architectural Pillars

- **Next.js 16 App Router with Standalone Output**: Optimized for low server footprint, Turbo-powered HMR, and server components where applicable, while housing rich interactive client experiences.
- **Micro-Proxy Gateway**: Configured via `next.config.ts` rewrites to proxy all `/api/*` and `/socket.io/*` calls transparently to the backend server, eliminating cross-origin browser issues in development and staging.
- **Decoupled Heavy Operations**: Direct client-to-Cloudinary signed video uploads and client-to-Mux streaming media delivery bypass Node.js server buffers, preventing proxy timeout limits.
- **Full Client Resilience**: Built-in offline detection (`OfflineDetector`), session expiry modals (`SessionExpiredModal`), and automatic reconnect jitter algorithms for WebSocket interruptions.

---

## Technology Stack

| Domain | Technology / Library | Role & Justification |
| :--- | :--- | :--- |
| **Framework** | Next.js `16.1.0` (App Router) | Server-side rendering, layout nesting, standalone production builds |
| **Runtime & Language**| React `19.2.3`, TypeScript | Latest React primitives (`use`, Server Components, Actions) with strict typing |
| **Styling & Design** | Tailwind CSS v4, Vanilla CSS utilities | Custom design system tokens (`globals.css`), dark mode support (`next-themes`) |
| **Typography** | `Plus Jakarta Sans`, `Outfit`, `Playfair Display`, `Geist Mono` | Self-hosted Google Fonts via `@next/font` |
| **Icons & Visuals** | `lucide-react`, `@phosphor-icons/react`, `antd` icons | Consistent UI iconography and status badges |
| **UI Primitives** | `@radix-ui/*` (Dialog, Dropdown, Tabs, Popover, Slider) | Accessible, unstyled headless primitives |
| **Smooth Motion** | `framer-motion` v12, GSAP v3, Lenis | Micro-interactions, page transitions, and smooth inertia scrolling |
| **Server State** | `@tanstack/react-query` v5 | Cache invalidation, query prefetching, optimistic UI updates |
| **Client State** | `zustand` v5 + `zundo` | Lightweight global stores (chat, workroom, code editor undo/redo) |
| **Real-Time Messaging**| `socket.io-client` v4.8 | Presence tracking, real-time workroom events, notifications |
| **Live Video & Voice** | ``, `@ricky0123/vad-web`, `onnxruntime-web` | In-room videoings and WebAssembly voice activity detection |
| **Code Playground** | `@monaco-editor/react`, `@tiptap/react` | In-browser VSCode-grade editor and rich-text document editors |
| **Auth & Security** | `next-auth` v4, `jose`, `@crewspark/auth` | JWT session management with custom dynamic expiration patching |
| **Payments** | Razorpay SDK integration | Milestone escrow funding, payout management, dispute processing |
| **Notifications** | Firebase Web SDK (`firebase/messaging`) | Web Push notifications via VAPID keys |
| **Localization** | `next-intl` v3 | Multi-language catalog support with full RTL readiness |

---

## Unified Account & Dual Workspace System

CrewSpark Freelance uses a **Single-Identity, Dual-Workspace Architecture**. A single authenticated user can act as both a **Client** (hiring, posting projects, funding escrow) and a **Seller / Freelancer** (publishing gigs, submitting proposals, delivering work).

### Workspace Mode Management (`src/lib/workspace-mode.ts`)

- **State Persistence**: Stored in the `active_workspace_mode` cookie (`max-age=1 year, SameSite=Lax`) and mirrored to `localStorage`.
- **SSR & Middleware Compatibility**: Storing the mode in a cookie enables Server Components and the Next.js middleware to resolve the user's active workspace before rendering.
- **Reactive Workspace Switching**: Changes trigger a `workspace-mode-change` custom window event so client components, navigation headers, and sidebar drawers re-sync instantly without a hard page reload.

### Route Protection & Redirection Flow (`src/proxy.ts`)

Next.js middleware gates all private routes using role-based access control (RBAC):

1. **Guest Access**: Public discovery paths (`/`, `/category/*`, `/browse-freelancers`, `/browse-projects`, `/service/*`, legal pages) are accessible without authentication.
2. **Setup Gate**: If `token.requiresProfileSetup` is true, all protected requests are intercepted and redirected to `/setup-profile`.
3. **Workspace Isolation**:
   - `/client/*` requires the `CLIENT` role. Freelancers visiting a `/client` route without a client role are routed to `/seller/marketplace` or `/onboarding`.
   - `/seller/*` requires the `FREELANCER` / `SELLER` role. Clients visiting a `/seller` route without a seller role are routed to `/client/marketplace` or `/seller/onboarding`.
4. **Database Verification Fallback**: If a newly onboarded user's JWT is stale, both `ClientLayout` and `SellerLayout` query `/users/me/roles` from the database and silently trigger `updateSession()`, avoiding erroneous lockouts.

---

## Routing & Page Breakdown

### Public & Discovery Surfaces

| Route | File Location | Purpose & Functionality |
| :--- | :--- | :--- |
| `/` | `src/app/page.tsx` | Dynamic root route. Logged-in users are redirected to their active workspace (`/client/marketplace` or `/seller/marketplace`). Guests see the landing page with platform metrics, categories, top talent, and trust guarantees. |
| `/browse-freelancers` | `src/app/browse-freelancers/page.tsx` | Talent directory featuring filterable seller cards, skill tags, hourly rate ranges, availability badges, and direct hire actions. |
| `/browse-projects` | `src/app/browse-projects/page.tsx` | Client job board displaying open projects, budgets (fixed/hourly), skill requirements, proposal counts, and direct proposal submission. |
| `/category/[category]` | `src/app/category/[category]/page.tsx` | Category discovery hub (Development, Design, AI, Marketing) with subcategory pills and curated gig listings. |
| `/service/[id]` | `src/app/service/[id]/page.tsx` | Comprehensive Gig showcase. Displays 3-tier pricing (Basic, Standard, Premium), delivery timelines, included revisions, portfolio media, seller bio, FAQs, and instant checkout CTA. |
| `/profile/[id]` | `src/app/profile/[id]/page.tsx` | Public freelancer portfolio displaying badges, ratings, completed order history, client testimonials, and verified skills. |
| `/offers/[offerId]` | `src/app/offers/[offerId]/page.tsx` | Direct custom offer landing page for reviewing scope, budget, and milestones sent privately in chat. |
| `/support` | `src/app/support/page.tsx` | Help center and support ticket creation portal (`freelanceApi.createSupportTicket`). |
| `/terms`, `/privacy`, `/cookies`, `/escrow-agreement` | `src/app/{terms,privacy,cookies,escrow-agreement}/` | Legal policy documents, compliance notices, and dispute resolution guidelines. |

---

### Authentication & Onboarding

| Route | File Location | Purpose & Functionality |
| :--- | :--- | :--- |
| `/(auth)/login` | `src/app/(auth)/login/page.tsx` | Email/password & Google OAuth authentication. Supports "Remember Me" session duration switching. |
| `/(auth)/register` | `src/app/(auth)/register/page.tsx` | Registration with real-time email existence verification and password strength checking. |
| `/setup-profile` | `src/app/setup-profile/page.tsx` | Mandatory post-signup onboarding step collecting full name, phone number, and location. |
| `/onboarding` | `src/app/onboarding/page.tsx` | Primary role selection wizard (Join as a Client to Hire vs Join as a Freelancer to Work). |
| `/seller/onboarding` | `src/app/seller/onboarding/page.tsx` | Multi-step freelancer seller setup: professional title, bio, category, verified skills, portfolio project, and payout account details. |

---

### Client Workspace (`/client/*`)

The client workspace provides employers and project owners complete control over posting jobs, evaluating candidates, and managing contracts:

- **`/client/marketplace`**: Curated discovery portal showing top-rated freelancers, trending services, and categorized search.
- **`/client/projects`**: Central project dashboard. Tracks open jobs, proposals received, awarded projects, and completed milestones.
- **`/client/projects/create`**: Multi-step project publishing wizard configuring title, category, required skill tags, budget type (fixed/hourly), timeline, and attachment uploads.
- **`/client/projects/[id]`**: Detailed project inspection screen. Clients review incoming freelancer proposals, inspect cover letters, check candidate credentials, and accept proposals by initializing escrow funding.
- **`/client/orders`**: Pipeline for all service orders purchased from gigs. Filterable by status (`Pending`, `In Progress`, `Delivered`, `Completed`, `Disputed`).
- **`/client/checkout/[id]`**: Secure payment checkout screen integrating the Razorpay escrow payment gateway.
- **`/client/payments`**: Financial dashboard showing total escrow funds deposited, payments released, downloadable tax invoices, and dispute refund accounts (UPI/Bank details).
- **`/client/messages`**: Dedicated messaging portal with unread counters, file previews, and custom offer acceptance triggers.
- **`/client/saved`**: Bookmarked freelance talent and saved service gigs for future hiring.
- **`/client/settings`**: Profile information, company details, billing addresses, security passwords, and push notification toggles.

---

### Seller / Freelancer Workspace (`/seller/*`)

Tailored for independent professionals to manage their service business, track proposals, deliver projects, and withdraw earnings:

- **`/seller/marketplace`**: Project discovery board where freelancers find open client jobs matching their skills and submit custom proposals.
- **`/seller/gigs`**: Gig catalog manager. Allows sellers to view active orders per gig, pause listings, edit pricing, or track impression analytics.
- **`/seller/create-gig` & `/seller/edit-gig/[id]`**: A comprehensive 5-step gig builder:
  1. *Overview*: Gig title, category, subcategory, search tags.
  2. *Pricing*: 3-tier package builder (`Basic`, `Standard`, `Premium`) defining package descriptions, prices, delivery days, revisions, and feature checklists.
  3. *Description & FAQ*: Tiptap rich-text service description and interactive FAQ accordion creator.
  4. *Requirements*: Client prompt questions required before work can commence.
  5. *Gallery*: Portfolio showcase images and direct signed Cloudinary video upload with upload progress tracking.
- **`/seller/orders`**: Fulfillment dashboard showing client requests awaiting acceptance, active order countdowns, revision requests, and completed orders.
- **`/seller/earnings`**: Financial center displaying *Available Balance* (withdrawable) and *Pending Escrow Balance* (held in escrow). Features a payout withdrawal form (UPI ID or Bank Account IFSC) and complete transaction ledger history.
- **`/seller/analytics`**: Visual charts displaying completed orders, gig conversion rates, earnings growth, and client review distributions.
- **`/seller/messages`**: Real-time communication interface with clients, equipped with a *Create Custom Offer* modal allowing sellers to send custom pricing and milestones directly into the chat stream.
- **`/seller/settings/portfolio`**: Interactive portfolio builder with case study metrics, client descriptions, screenshots, and live project URLs.

---

### The Collaborative Workroom (`/workroom/[orderId]`)

The Workroom is the mission-critical collaboration center for an active contract, shared between Client and Seller. It consolidates all order operations into a single view:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            Workroom Header                                  │
│ Order #ID • Status: IN_PROGRESS • Milestone: 2/3 • Total Escrow: $1,200     │
├──────────────────────────────────────┬──────────────────────────────────────┤
│ Collaboration Tabs                   │ Context Sidebar                      │
│ [Chat] [Files] [Activity] [Payments] │ • Order Summary & Deadline           │
│ ──────────────────────────────────── │ • Milestone Timeline & Progress      │
│                                      │ • Counterpart Profile & Stats        │
│ • Live Socket Message Feed           │ • Final Deliverables Card            │
│ • Voice Note Playback / Recorder     │ • Action CTAs:                       │
│ • Milestone Status Updates           │   - [Submit Delivery] (Seller)       │
│ • Live Videoing Launcher        │   - [Request Revision] (Client)      │
│                                      │   - [Release Payment] (Client)       │
│                                      │   - [Raise Dispute] (Both)           │
└──────────────────────────────────────┴──────────────────────────────────────┘
```

#### Core Workroom Features

1. **Collaboration Tabs**:
   - **Chat**: Encrypted conversation feed with file attachments, voice audio notes, and milestone event notices.
   - **Files**: Centralized repository of all files exchanged across chat and formal deliveries, with search, type filtering (images, documents, archives), and instant download.
   - **Activity**: Audit log tracking every milestone completion, delivery timestamp, review event, and payment transaction.
   - **Project & Contract**: Review the original gig package requirements, client brief, and binding terms.
   - **Payments**: Escrow breakdown showing funded milestones, released funds, and receipt generator.
   - **Policies**: Cancellation rules, escrow release terms, and dispute guidelines.
2. **Delivery & Revision Flow**:
   - The seller submits deliverables via `SubmitDeliveryModal` (title, notes, file attachments, and delivery type).
   - The client can either approve the delivery (`completeOrder` / `releaseMilestone`) or request modifications via `RevisionRequestModal` (with specific change notes).
3. **Escrow Release & Review System**:
   - Once work is approved, the client triggers `releaseMilestone`. Funds move from pending escrow to the seller's available wallet balance.
   - Both parties submit two-way feedback (`ReviewModal`) scoring quality, communication, and deadline adherence.
4. **Dispute Resolution Mediation**:
   - If a stalemate occurs, either party can trigger `DisputeModal`.
   - The order freezes, notifying platform administrators.
   - Admins resolve disputes via `DisputeResolutionModal` with audit comments and optional partial refund percentages.
5. **Live Video Sessions with WebAssembly VAD**:
   - Integrated via `` for one-on-one video calls directly inside the workroom.
   - Enhanced with `@ricky0123/vad-web` and `onnxruntime-web` (served from `/vad/*`) to detect voice activity in real time, visualizing active speaking states without transmitting uncompressed audio.

---

### In-Browser Code Playground / Snippet Editor

Located under `src/components/editor/`, this module offers a complete lightweight IDE within the marketplace:

- **Monaco Editor Integration**: Powered by `@monaco-editor/react` with support for JavaScript, TypeScript, HTML, CSS, JSON, and Python.
- **Split Panel System**: Resizable code and preview panels utilizing `react-resizable-panels`.
- **Live Sandboxed Execution**: Secure iframe execution with custom console interception.
- **History & Reversion**: Undo/redo state tree powered by `zundo` middleware on `editor-store.ts`.
- **Snippet Sharing**: Ability to save code snippets to the backend and generate shareable links (`/s/:code`).

---

## State Management & Data Layer

The application separates state into two distinct lifecycles: **Server State** and **Client Store State**.

```
                           ┌───────────────────────────────┐
                           │      Component / Page         │
                           └───────┬───────────────┬───────┘
                                   │               │
                 Server State (Data)│               │Client State (UI)
                                   ▼               ▼
                        ┌──────────────────┐ ┌──────────────────┐
                        │ TanStack Query v5│ │  Zustand Stores  │
                        └────────┬─────────┘ └────────┬─────────┘
                                 │                    │
                          API Client Cache        • useChat
                          • useGigs               • useWorkroomStore
                          • useProjects           • editor-store
                          • useOrders             • useingsStore
                          • useSellerProfile      • useActivityStore
```

### Server State (React Query v5)

Configured in `src/lib/query-client.ts` with sensible defaults:
- `staleTime`: 60 seconds (prevents aggressive refetching during rapid tab switching).
- `refetchOnWindowFocus`: false in development to maintain stability.
- Dedicated query hooks under `src/hooks/freelance/` wrap common API calls (`useGigs`, `useProjects`, `useOrders`, `useProposals`, `useContracts`, `useSellerProfile`).

### Client Stores (Zustand v5)

- **`useChat` (`src/hooks/chat/useChat.ts`)**: Manages the global messaging state: active conversation, thread history, unread badge counters, typing indicator maps, and offline message queueing.
- **`useWorkroomStore` (`src/app/workroom/[orderId]/store/workroomStore.ts`)**: Stores the active order object, milestone progress list, deliverable cards, and live collaboration feed for the current workroom.
- **`editor-store.ts` (`src/stores/editor-store.ts`)**: Tracks open editor tabs, code buffers, active language, theme, font size, and execution output.
- **`useingsStore.ts` (`src/stores/useingsStore.ts`)**: Tracks scheduledings, active call participants, and camera/microphone states.
- **`useActivityStore.ts` (`src/stores/useActivityStore.ts`)**: Manages non-blocking activity notifications and micro-alerts.

---

## Real-Time Infrastructure (Socket.io & WebRTC)

Real-time capabilities are orchestrated through `ChatSocketContext` (`src/context/ChatSocketContext.tsx`) and `socketService` (`src/lib/socket.ts`).

### Connection Management

- Handshake is authenticated using the user's JWT bearer token:
  ```ts
  io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket'],
    reconnectionAttempts: 20,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    randomizationFactor: 0.5,
  })
  ```
- **Reconnection Resilience**: Exponential backoff with 50% random jitter prevents reconnection storms on server restarts. Stale sockets are cleanly disconnected on page navigation to avoid ghost listeners.

### Event Protocol Matrix

| Socket Event | Direction | Payload | Description |
| :--- | :--- | :--- | :--- |
| `join_room` / `leave_room` | Client → Server | `{ roomId }` | Subscribes/unsubscribes client to workroom or conversation events. |
| `send_message` | Client → Server | `{ conversationId, content, attachments, replyTo }` | Sends a chat message. |
| `new_message` | Server → Client | `MessageObject` | Broadcasts new message to participants; increments unread counter. |
| `typing_start` / `typing_stop`| Bidirectional | `{ conversationId, userId }` | Drives dynamic "typing..." indicators. |
| `user_presence` | Server → Client | `{ userId, status, lastSeen }` | Updates live presence map (`online`, `away`, `offline`). |
| `order_updated` | Server → Client | `{ orderId, status, milestoneId }` | Triggers cache invalidation and UI state transitions in Workroom. |
| `payment_confirmed` | Server → Client | `{ orderId, milestoneId, amount }` | Updates escrow balance and unlocks the next milestone immediately. |

---

## Escrow Payments & Financial Lifecycle

CrewSpark operates a zero-risk **Milestone-Based Escrow Model** powered by Razorpay.

```
[Phase 1: Gig / Proposal Request]
               │
               ▼
[Phase 2: Seller Acceptance] ──(Seller Declines)──> [Order Cancelled]
               │
               ▼
[Phase 3: Escrow Funding] (Client deposits milestone funds via Razorpay)
               │
               ▼
[Phase 4: Order In Progress] (Funds held safely in CrewSpark Escrow)
               │
               ▼
[Phase 5: Delivery & Review] (Seller submits work deliverables)
               │
      ┌────────┴────────┐
      ▼                 ▼
[Revision Requested]  [Milestone Approved]
      │                 │
      ▼                 ▼
[Resubmission]    [Funds Released to Seller Wallet]
                        │
                        ▼
                  [Seller Payout Request] (Transferred to UPI / Bank Account)
```

1. **Order Initialization**: The client requests an order from a Gig (`requestOrder`) or accepts a freelancer's proposal (`acceptProposal`).
2. **Escrow Deposit**: The client funds the milestone via Razorpay checkout (`initializeOrderPayment`). Payment signatures are verified server-side (`verifyFreelancePayment`).
3. **Escrow Guarantee**: Funds remain locked in platform escrow. The freelancer can work with confidence knowing payment is secured.
4. **Milestone Release**: Upon delivery approval, the client clicks **Release Funds** (`releaseMilestone`). Money is instantly credited to the seller's available wallet balance.
5. **Withdrawal**: Sellers request fund withdrawals via UPI or NEFT/IMPS bank transfer (`requestWithdrawal`).

---

## File & Media Delivery Pipeline

The application eliminates backend bottlenecking by offloading heavy media directly to cloud storage providers.

### Direct Cloudinary Video Upload (`uploadVideo`)

To avoid the 30-second proxy timeout of dev servers and Node gateways during multi-gigabyte video uploads:
1. Client requests an HMAC-SHA1 signed payload from the backend:
   `GET /freelance/gigs/video-upload-signature` (< 50ms).
2. The browser uploads the raw video file directly to Cloudinary's upload API via `XMLHttpRequest` with upload progress event listeners.
3. On completion, Cloudinary returns the CDN `secure_url` and `public_id`, which are saved to the Gig record.

### Document & Delivery Attachments (`uploadDeliveryFile`)

- Delivery attachments (ZIP archives, source code packages, high-res assets) are uploaded through multipart form handlers (`/freelance/orders/upload-delivery`) with MIME validation.
- Sanitized file downloads are executed safely using browser Blob streams via `downloadjs` and `file-saver`.

### Mux Video Player

Gigs with video showcases and portfolio showreels use `@mux/mux-player-react` with HLS streaming (`hls.js`) for adaptive bitrate playback across mobile and desktop.

---

## Security, Authentication & Middleware

### Dynamic Session Cookie Strategy (`src/app/api/auth/[...nextauth]/route.ts`)

NextAuth sets a persistent 15-day cookie by default. `freelance-web` wraps the NextAuth route handler to support transient guest sessions:
- **`remember = true`**: Keeps the persistent 15-day `Max-Age` header.
- **`remember = false`**: Strips `Max-Age` and `Expires` from `set-cookie`, transforming it into an in-memory **Session Cookie** that is discarded automatically when the browser window closes.

### Security Headers & Worker Policies (`next.config.ts`)

- **Cross-Origin-Opener-Policy (COOP)**: `same-origin` enforced across all routes.
- **Cross-Origin-Embedder-Policy (COEP)**: Configured as `require-corp` on VAD paths (`/vad/*`) to allow `SharedArrayBuffer` usage by WebAssembly audio workers.
- **Worker Isolation**: Custom headers grant `application/wasm` for ONNX binaries and `application/javascript` with `same-site` CORP for PDF.js web workers.

### End-to-End Encryption (E2EE) Provider

`src/providers/e2ee/E2EEProvider.tsx` provides client-side public-key encryption utilities for sensitive direct messaging and contract negotiations.

---

## Directory Structure

```
apps/freelance-web/
├── public/                     # Static assets, logos, illustration badges
│   ├── vad/                    # ONNX Runtime Web & Silero VAD WASM binaries
│   └── pdf.worker.min.mjs      # PDF.js render worker script
├── scripts/
│   └── copy-vad.js             # Predev/prebuild script copying WASM assets to public/
├── src/
│   ├── app/                    # Next.js 16 App Router tree
│   │   ├── (auth)/             # Login, Register, Forgot Password
│   │   ├── _shared/            # Shared components (Headers, Footers, GigCard, etc.)
│   │   ├── api/                # Route handlers (NextAuth, telemetries, downloads)
│   │   ├── browse-freelancers/ # Talent directory
│   │   ├── browse-projects/    # Client job board
│   │   ├── category/           # Taxonomy discovery pages
│   │   ├── client/             # Protected Client workspace (/client/*)
│   │   ├── freelance-landing/  # Modular landing page sections
│   │   ├── offers/             # Custom offer landing & checkout
│   │   ├── onboarding/         # Role onboarding wizards
│   │   ├── profile/            # Public seller portfolio pages
│   │   ├── seller/             # Protected Seller workspace (/seller/*)
│   │   ├── service/            # Gig details & package pricing
│   │   ├── setup-profile/      # Post-registration profile completion
│   │   ├── support/            # Customer support tickets
│   │   ├── workroom/           # Shared Order Collaboration Workroom
│   │   ├── globals.css         # Tailwind v4 theme tokens & typography classes
│   │   ├── layout.tsx          # Root layout (Fonts, Providers, Toaster)
│   │   └── page.tsx            # Root router / redirect controller
│   ├── components/             # Reusable UI component library
│   │   ├── chat/               # Voice bubbles, voice recorder
│   │   ├── editor/             # Monaco code editor, snippet tabs, settings
│   │   ├── live/               # Live stream & videoing cards
│   │   ├── messaging/          # MessagingInterface, ConversationList, ChatWindow
│   │   ├── skeletons/          # Route-aware loading skeleton placeholders
│   │   └── ui/                 # Headless Radix UI styled wrappers
│   ├── config/                 # Static platform configurations
│   ├── context/                # React contexts (ChatSocketContext, SidebarContext)
│   ├── features/               # Domain-specific feature modules
│   │   └── workroom/           # Workroom chat, sockets, and context providers
│   ├── hooks/                  # Custom React hooks
│   │   ├── chat/               # useChat, useChatMessages, useCommunity
│   │   └── freelance/          # useGigs, useProjects, useOrders, useProposals
│   ├── i18n/                   # Next-intl request handler & locale resolver
│   ├── lib/                    # Core libraries, API clients & utilities
│   │   ├── api-client.ts       # Axios instance with 401 session expiry interceptors
│   │   ├── freelance-api.ts    # Complete typed API catalog for the marketplace
│   │   ├── socket.ts           # Socket.io connection manager with backoff jitter
│   │   ├── upload-utils.ts     # Direct Cloudinary & file upload helpers
│   │   └── workspace-mode.ts   # Cookie & localStorage workspace switcher
│   ├── providers/              # React Context Providers (Query, Socket, Session)
│   ├── proxy.ts                # Next.js middleware enforcing RBAC & route protection
│   ├── stores/                 # Zustand stores (editorings, activities)
│   └── types/                  # TypeScript interfaces (freelance.ts, settings.ts)
├── next.config.ts              # Next.js config (rewrites, redirects, headers, turbopack)
├── package.json                # Dependencies, scripts, and build commands
└── tsconfig.json               # TypeScript configuration with `@/*` path alias
```

---

## Configuration & Environment Variables

Create a `.env` file in `apps/freelance-web` with the following keys:

```bash
# ---------------------------------------------------------------------------
# App & Authentication
# ---------------------------------------------------------------------------
NEXTAUTH_URL=http://localhost:3001
NEXT_PUBLIC_FRONTEND_URL=http://localhost:3001
NEXTAUTH_SECRET=your-secure-nextauth-secret-key-min-32-chars

# ---------------------------------------------------------------------------
# Backend API & Gateway
# ---------------------------------------------------------------------------
NEXT_PUBLIC_API_URL=http://127.0.0.1:4000
BACKEND_URL=http://127.0.0.1:4000

# ---------------------------------------------------------------------------
# Google OAuth Credentials
# ---------------------------------------------------------------------------
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret

# ---------------------------------------------------------------------------
# Firebase Web Push Notifications (FCM)
# ---------------------------------------------------------------------------
NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSy...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=crewspark-xxx.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=crewspark-xxx
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=crewspark-xxx.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=1234567890
NEXT_PUBLIC_FIREBASE_APP_ID=1:1234567890:web:abcdef
NEXT_PUBLIC_FIREBASE_VAPID_KEY=BPo-Y3lKVq...
```

---

## Scripts & Local Development

### Prerequisites

- **Node.js**: `v20.x` or higher
- **Package Manager**: `npm` (workspaces enabled via monorepo root)
- **Running Backend**: The CrewSpark core backend service running on port `4000`.

### Development Commands

Run all commands from within `apps/freelance-web` (or via monorepo root using `--filter freelance-web`):

```bash
# 1. Copy required ONNX Runtime WASM binaries and PDF.js workers
npm run copy:vad

# 2. Start the Turbopack development server on port 3001 (Recommended)
npm run dev

# 3. Fallback: Start with Webpack if Turbo encounters native binary conflicts
npm run dev:webpack

# 4. Run ESLint code checks
npm run lint

# 5. Build for production (Standalone output)
npm run build

# 6. Start production server on port 3001
npm run start
```

> **Note on `predev` & `copy:vad`**: The `copy:vad` script runs automatically prior to `dev` and `build`. It copies ONNX WASM binaries (`ort-wasm-simd-threaded.wasm`) and the `pdf.worker.min.mjs` script into `public/`, ensuring WebAssembly and PDF rendering operate without CDN dependencies.
