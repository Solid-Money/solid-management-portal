import {
  Activity,
  ArrowDownToLine,
  Gavel,
  BadgePercent,
  AlertTriangle,
  BarChart2,
  BellRing,
  Headphones,
  Inbox,
  KeyRound,
  LayoutDashboard,
  Settings2,
  ArrowRightLeft,
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  CircleAlert,
  Coins,
  CreditCard,
  DollarSign,
  Gauge,
  Gift,
  Globe,
  Image,
  Layers,
  LayoutTemplate,
  LifeBuoy,
  ListTodo,
  Megaphone,
  Percent,
  Presentation,
  Receipt,
  Repeat,
  ScrollText,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  Terminal,
  TrendingUp,
  UserCog,
  Users,
  UsersRound,
  Undo2,
  Vault,
  Wallet,
  Workflow,
  Zap,
  type LucideIcon,
} from "lucide-react";

export interface NavLink {
  href: string;
  label: string;
  /** One line explaining what the page is for, shown inside a submenu. */
  description: string;
  icon: LucideIcon;
}

export interface NavGroup {
  label: string;
  icon: LucideIcon;
  /** Shows the count of support cases waiting on a human. */
  supportBadge?: boolean;
  /** Shows the count of tasks with something new for the admin. */
  tasksBadge?: boolean;
  /** Present for a top-level link with no submenu. */
  href?: string;
  items?: NavLink[];
}

/**
 * The dashboard's navigation, grouped.
 *
 * Thirteen top-level links stretched the bar past the width of the window and
 * left it with a horizontal scrollbar; grouping them keeps every page one hover
 * away without the bar ever overflowing. Grouping is by the job being done —
 * who is this user / what happened / where is the money / what do we pay and
 * charge / what are we promoting — rather than by which service owns the data.
 *
 * Config is its own group rather than a corner of Growth: what we pay users and
 * what we charge them are set by different people at different times, and one
 * of the two moves real money out of their accounts.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    icon: LayoutDashboard,
    href: "/overview",
  },
  {
    label: "Tasks",
    icon: ListTodo,
    tasksBadge: true,
    href: "/tasks",
  },
  {
    label: "Users",
    icon: Users,
    href: "/users",
  },
  {
    label: "Support",
    icon: Headphones,
    supportBadge: true,
    items: [
      {
        href: "/support",
        label: "Inbox",
        description: "Customer conversations, Solid AI drafts and handoffs",
        icon: Inbox,
      },
      {
        href: "/error-lookup",
        label: "Error Lookup",
        description: "Trace the Ref on a user's failure screen to what happened",
        icon: CircleAlert,
      },
      {
        href: "/support/card-spend-blocks",
        label: "Card Blocks",
        description:
          "Cards declined on every payment by a backend block — preview, then lift",
        icon: CreditCard,
      },
      {
        href: "/security/revoke-sessions",
        label: "Session Revoke",
        description:
          "Sign accounts out in bulk during an incident — preview, then revoke",
        icon: ShieldAlert,
      },
      {
        href: "/support/privacy-requests",
        label: "Privacy requests",
        description:
          "GDPR erasure and data-copy requests: deadlines, checks, preview and approve",
        icon: ShieldCheck,
      },
      {
        href: "/support/articles",
        label: "Help Center",
        description: "Articles on support.solid.xyz, in the app and behind Solid AI",
        icon: BookOpen,
      },
      {
        href: "/support/settings",
        label: "Settings",
        description: "Solid AI mode, saved replies, incidents and on-call",
        icon: Settings2,
      },
      {
        href: "/support/reports",
        label: "Reports",
        description: "Volume, response times, AI resolution and the complaint register",
        icon: BarChart2,
      },
    ],
  },
  {
    label: "Activity",
    icon: Activity,
    items: [
      {
        href: "/activity",
        label: "Activity Feed",
        description: "Every deposit, withdrawal and transfer across all users",
        icon: Activity,
      },
      {
        href: "/swaps",
        label: "Swaps",
        description:
          "Successful, failed and stuck swaps over time, and why they failed",
        icon: Repeat,
      },
      {
        href: "/card-transactions",
        label: "Card Transactions",
        description: "Card spend with cashback and the fees charged on it",
        icon: CreditCard,
      },
      {
        href: "/wallet-topups",
        label: "Wallet Top-ups",
        description:
          "Apple Pay and Google Pay top-ups through Wirex, with their estimation ids",
        icon: Smartphone,
      },
      {
        href: "/errors",
        label: "Errors",
        description: "What went wrong for users, live, with plain-English reasons",
        icon: AlertTriangle,
      },
      {
        href: "/app-performance",
        label: "App performance",
        description:
          "How long the app takes to show balances at launch and on return, and what holds it up",
        icon: Gauge,
      },
    ],
  },
  {
    label: "Analytics",
    icon: BarChart3,
    items: [
      {
        href: "/analytics/overview",
        label: "Overview",
        description: "Is the business moving, and is anything on fire",
        icon: BarChart3,
      },
      {
        href: "/analytics/revenue",
        label: "Revenue",
        description: "What we earn, from what, and from whom",
        icon: DollarSign,
      },
      {
        href: "/analytics/rewards",
        label: "Rewards",
        description: "What we have paid, what we owe, and whether we can pay it",
        icon: Gift,
      },
      {
        href: "/analytics/funnel",
        label: "Funnel",
        description: "Where users drop off, and where deposits fail",
        icon: TrendingUp,
      },
      {
        href: "/analytics/signals",
        label: "Signals",
        description: "User segments, and the Metabase dashboards being retired",
        icon: UsersRound,
      },
      {
        href: "/analytics/glossary",
        label: "Glossary",
        description: "What every metric on this dashboard actually means",
        icon: BookOpen,
      },
    ],
  },
  {
    label: "Treasury",
    icon: Wallet,
    items: [
      {
        href: "/wallets",
        label: "Wallets",
        description:
          "Every production wallet's balance, refills and auto-refill",
        icon: Wallet,
      },
      {
        href: "/tier-refunds",
        label: "Tier refunds",
        description:
          "Refund paid Prime/Ultra memberships, approve and follow refunds",
        icon: Undo2,
      },
      {
        href: "/withdrawals",
        label: "Withdrawals",
        description:
          "Earn withdrawal queues: free funds in protocols or by bridge, then propose the solve to the Safe",
        icon: ArrowDownToLine,
      },
      {
        href: "/liquidations",
        label: "Liquidations",
        description:
          "Card credit loans by health: grace clocks, loans that can be sold, and the plan for each",
        icon: Gavel,
      },
      {
        href: "/vaults",
        label: "Vaults",
        description:
          "Each vault's strategy: TVL and flows, allocation, depegged positions, share price, APY and fees",
        icon: Vault,
      },
      {
        href: "/stuck-transfers",
        label: "Stuck transfers",
        description:
          "Pay out failed bank deposits and recover tokens stuck at deposit addresses — preview, then confirm",
        icon: LifeBuoy,
      },
      {
        href: "/landing-apy",
        label: "Landing APY",
        description: "The APY figures shown on the marketing site",
        icon: TrendingUp,
      },
    ],
  },
  {
    label: "Config",
    icon: SlidersHorizontal,
    items: [
      {
        href: "/rewards-config",
        label: "Rewards",
        description: "Tiers, cashback rates, bonuses and referral rewards",
        icon: Gift,
      },
      {
        href: "/bulk",
        label: "Bulk",
        description:
          "Act on many users at once: re-send stuck cashback, gift tier trials",
        icon: Layers,
      },
      {
        href: "/fees-config",
        label: "Fees",
        description: "Per-tier fee rates on every product we charge on",
        icon: Percent,
      },
      {
        href: "/deposit-fees",
        label: "Deposit Fees",
        description:
          "The fee on bridged deposits, per route and source chain",
        icon: ArrowRightLeft,
      },
      {
        href: "/fee-promotions",
        label: "Fee Promotions",
        description:
          "Time-boxed free fees, e.g. each user's first SEPA deposits to the euro account",
        icon: BadgePercent,
      },
      {
        href: "/costs-config",
        label: "Costs",
        description: "KYC, card and rail costs behind every margin number",
        icon: Receipt,
      },
      {
        href: "/anti-abuse",
        label: "Anti-abuse",
        description:
          "Merchants excluded from cashback and referrals, referral spend rules, and known service wallets",
        icon: ShieldAlert,
      },
      {
        href: "/sign-in-codes",
        label: "Sign-in codes",
        description:
          "Email codes for signup, recovery and email changes: lifetimes, recovery session, email branding, older app builds",
        icon: KeyRound,
      },
      {
        href: "/address-poisoning",
        label: "Address poisoning",
        description:
          "Planted lookalike transfers kept out of Activity and Recent, and the app's Send-screen warnings",
        icon: ShieldCheck,
      },
      {
        href: "/tokens",
        label: "Tokens",
        description:
          "The tokens the app lists for swaps, wallets and deposit addresses",
        icon: Coins,
      },
      {
        href: "/countries",
        label: "Countries",
        description:
          "Where Wirex, Rain and TransFi take new sign-ups, and what is live",
        icon: Globe,
      },
      {
        href: "/ai-api",
        label: "AI API",
        description:
          "Agent API keys: usage, daily charges, cashback and model prices",
        icon: Bot,
      },
      {
        href: "/internal-team",
        label: "Internal Team",
        description:
          "Staff and testers: who gets team-only features and rollouts first",
        icon: UserCog,
      },
      {
        href: "/general-config",
        label: "General",
        description: "One-off switches with no other home, like Rain RTF",
        icon: SlidersHorizontal,
      },
      {
        href: "/audit-log",
        label: "Audit log",
        description: "Who changed what in this portal, when, and from what",
        icon: ScrollText,
      },
    ],
  },
  {
    label: "Growth",
    icon: Megaphone,
    items: [
      {
        href: "/campaigns",
        label: "Campaigns",
        description: "Merchant cashback campaigns and their spend",
        icon: Megaphone,
      },
      {
        href: "/business-preorders",
        label: "Business pre-orders",
        description:
          "Who reserved a Solid Business account: company details, refunds and the offer's price and settings",
        icon: Briefcase,
      },
      {
        href: "/cohorts",
        label: "Cohorts",
        description: "User segments and email exports for lifecycle sends",
        icon: UsersRound,
      },
      {
        href: "/push-notifications",
        label: "Push notifications",
        description:
          "Targeted pushes and A/B tests to an uploaded user list, opening any screen",
        icon: BellRing,
      },
      {
        href: "/nudges",
        label: "Automated nudges",
        description:
          "Every automated push and email as a journey graph: copy, Brevo templates, timing and rules",
        icon: Workflow,
      },
      {
        href: "/referrals",
        label: "Referral Lookup",
        description: "Who a referral code belongs to and who used it",
        icon: Share2,
      },
      {
        href: "/referral-review",
        label: "Referral Review",
        description:
          "Approve or reject held referral rewards, block referrers, re-check unpaid",
        icon: ShieldCheck,
      },
      {
        href: "/referral-v4-review",
        label: "Referral v4 review",
        description: "Approve or reject referral v4 card credit bonuses held for review",
        icon: ShieldCheck,
      },
      {
        href: "/referral-boosts",
        label: "Referral boosts",
        description:
          "Limited-time multipliers on referral v4 card credit bonuses",
        icon: Zap,
      },
      {
        href: "/investor-room",
        label: "Investor room",
        description:
          "The deck on investors.solid.xyz: a link per investor, who opened it and time per slide",
        icon: Presentation,
      },
      {
        href: "/kols",
        label: "KOLs",
        description:
          "KOLs and the perks their special referral codes give: membership discounts and free SEPA deposits",
        icon: Star,
      },
    ],
  },
  {
    label: "Content",
    icon: Sparkles,
    items: [
      {
        href: "/whats-new",
        label: "What's New",
        description: "The in-app release-notes carousel",
        icon: Sparkles,
      },
      {
        href: "/promotions-banner",
        label: "Promotions Banner",
        description: "Banners shown on the app's home and savings screens",
        icon: Image,
      },
      {
        href: "/scripts",
        label: "Scripts",
        description: "One-off maintenance jobs and backfills",
        icon: Terminal,
      },
      {
        href: "/artifacts",
        label: "Claude Artifacts",
        description: "Dashboards and reports published from Claude, embedded",
        icon: LayoutTemplate,
      },
    ],
  },
];

/** Every link in the navigation, flattened — used for active-state matching. */
export const NAV_LINKS: NavLink[] = NAV_GROUPS.flatMap((group) =>
  group.items ??
  (group.href
    ? [
        {
          href: group.href,
          label: group.label,
          description: "",
          icon: group.icon,
        },
      ]
    : [])
);

/** Whether `pathname` is inside `href` (so /users/123 lights up "Users"). */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Whether any link in the group is the current page. */
export function isActiveGroup(pathname: string, group: NavGroup): boolean {
  if (group.href) return isActivePath(pathname, group.href);
  return (group.items ?? []).some((item) => isActivePath(pathname, item.href));
}
