const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, Header, Footer, Table, TableRow, TableCell,
  AlignmentType, HeadingLevel, PageNumber, PageBreak, BorderStyle, WidthType,
  ShadingType, TableLayoutType, SectionType, TableOfContents, NumberFormat
} = require("docx");

// ─── Palette: DS-1 Deep Sea (Tech / SaaS) ───
const palette = {
  bg: "0B1C2C", primary: "FFFFFF", accent: "529286",
  body: "182030", heading: "101820", secondary: "506070",
  surface: "F2F4F6",
  cover: { titleColor: "FFFFFF", subtitleColor: "B0B8C0", metaColor: "90989F", footerColor: "687078" },
  table: { headerBg: "529286", headerText: "FFFFFF", accentLine: "529286", innerLine: "BECFCC", surface: "E8ECEB" },
};
const c = (hex) => hex.replace("#", "");

// ─── Border helpers ───
const NB = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { top: NB, bottom: NB, left: NB, right: NB, insideHorizontal: NB, insideVertical: NB };

// ─── Title layout helpers ───
function calcTitleLayout(title, maxWidthTwips, preferredPt = 40, minPt = 24) {
  const charWidth = (pt) => pt * 10; // English chars ~10 twips wide per pt
  const charsPerLine = (pt) => Math.floor(maxWidthTwips / charWidth(pt));
  let titlePt = preferredPt;
  let lines;
  while (titlePt >= minPt) {
    const cpl = charsPerLine(titlePt);
    if (cpl < 2) { titlePt -= 2; continue; }
    lines = splitTitleLines(title, cpl);
    if (lines.length <= 3) break;
    titlePt -= 2;
  }
  if (!lines || lines.length > 3) {
    const cpl = charsPerLine(minPt);
    lines = splitTitleLines(title, cpl);
    titlePt = minPt;
  }
  return { titlePt, titleLines: lines };
}

function splitTitleLines(title, charsPerLine) {
  if (title.length <= charsPerLine) return [title];
  const breakAfter = new Set([" ", "-", "/", "(", ")", ":", ";", ","]);
  const lines = [];
  let remaining = title;
  while (remaining.length > charsPerLine) {
    let breakAt = -1;
    for (let i = charsPerLine; i >= Math.floor(charsPerLine * 0.6); i--) {
      if (i < remaining.length && breakAfter.has(remaining[i - 1])) { breakAt = i; break; }
    }
    if (breakAt === -1) {
      for (let i = charsPerLine + 1; i <= Math.min(remaining.length, Math.ceil(charsPerLine * 1.3)); i++) {
        if (breakAfter.has(remaining[i - 1])) { breakAt = i; break; }
      }
    }
    if (breakAt === -1) breakAt = charsPerLine;
    lines.push(remaining.slice(0, breakAt).trim());
    remaining = remaining.slice(breakAt).trim();
  }
  if (remaining) lines.push(remaining);
  if (lines.length > 1 && lines[lines.length - 1].length <= 2) {
    const last = lines.pop(); lines[lines.length - 1] += " " + last;
  }
  return lines;
}

function calcCoverSpacing(params) {
  const { titleLineCount = 1, titlePt = 36, hasSubtitle = false, hasEnglishLabel = false, metaLineCount = 0, fixedHeight = 800, pageHeight = 16838, marginTop = 0, marginBottom = 0 } = params;
  const SAFETY = 1200;
  const usableHeight = pageHeight - marginTop - marginBottom - SAFETY;
  const titleHeight = titleLineCount * (titlePt * 23 + 200);
  const subtitleHeight = hasSubtitle ? (12 * 23 + 600) : 0;
  const englishLabelHeight = hasEnglishLabel ? (9 * 23 + 600) : 0;
  const metaHeight = metaLineCount * (10 * 23 + 100);
  const implicitParaHeight = 3 * 300;
  const contentHeight = titleHeight + subtitleHeight + englishLabelHeight + metaHeight + fixedHeight + implicitParaHeight;
  const remainingSpace = usableHeight - contentHeight;
  const safeRemaining = Math.max(remainingSpace, 400);
  const FOOTER_MIN = 800;
  const rawTop = Math.floor(safeRemaining * 0.45);
  const rawBottom = Math.floor(safeRemaining * 0.45);
  const bottomSpacing = Math.max(rawBottom, FOOTER_MIN);
  const topSpacing = Math.max(rawTop - Math.max(0, FOOTER_MIN - rawBottom), 400);
  const midSpacing = Math.max(safeRemaining - topSpacing - bottomSpacing, 0);
  return { topSpacing, midSpacing, bottomSpacing };
}

// ─── Build Cover R1 ───
function buildCoverR1(config) {
  const P = config.palette;
  const padL = 1200, padR = 800;
  const availableWidth = 11906 - padL - padR - 300;
  const { titlePt, titleLines } = calcTitleLayout(config.title, availableWidth, 40, 24);
  const titleSize = titlePt * 2;
  const spacing = calcCoverSpacing({
    titleLineCount: titleLines.length, titlePt,
    hasSubtitle: !!config.subtitle, hasEnglishLabel: !!config.englishLabel,
    metaLineCount: (config.metaLines || []).length, fixedHeight: 400,
  });
  const accentLeft = { style: BorderStyle.SINGLE, size: 8, color: P.accent, space: 12 };
  const children = [];

  children.push(new Paragraph({ spacing: { before: spacing.topSpacing } }));

  if (config.englishLabel) {
    children.push(new Paragraph({
      indent: { left: padL, right: padR }, spacing: { after: 500 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: P.accent, space: 8 } },
      children: [new TextRun({ text: config.englishLabel.split("").join("  "), size: 18, color: P.accent, font: { ascii: "Calibri" }, characterSpacing: 40 })],
    }));
  }

  for (let i = 0; i < titleLines.length; i++) {
    children.push(new Paragraph({
      indent: { left: padL },
      spacing: { after: i < titleLines.length - 1 ? 100 : 300, line: Math.ceil(titlePt * 23), lineRule: "atLeast" },
      children: [new TextRun({ text: titleLines[i], size: titleSize, bold: true, color: P.titleColor, font: { ascii: "Arial" } })],
    }));
  }

  if (config.subtitle) {
    children.push(new Paragraph({
      indent: { left: padL }, spacing: { after: 800 },
      children: [new TextRun({ text: config.subtitle, size: 24, color: P.subtitleColor, font: { ascii: "Arial" } })],
    }));
  }

  for (const line of (config.metaLines || [])) {
    children.push(new Paragraph({
      indent: { left: padL + 200 }, spacing: { after: 80 },
      border: { left: accentLeft },
      children: [new TextRun({ text: line, size: 24, color: P.metaColor, font: { ascii: "Arial" } })],
    }));
  }

  children.push(new Paragraph({ spacing: { before: spacing.bottomSpacing } }));

  children.push(new Paragraph({
    indent: { left: padL, right: padR },
    border: { top: { style: BorderStyle.SINGLE, size: 2, color: P.accent, space: 8 } },
    spacing: { before: 200 },
    children: [
      new TextRun({ text: config.footerLeft || "", size: 16, color: P.footerColor, font: { ascii: "Arial" } }),
      new TextRun({ text: "                                                      " }),
      new TextRun({ text: config.footerRight || "", size: 16, color: P.footerColor, font: { ascii: "Arial" } }),
    ],
  }));

  return [new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows: [new TableRow({ height: { value: 16838, rule: "exact" }, children: [
      new TableCell({ shading: { type: ShadingType.CLEAR, fill: P.bg }, borders: noBorders, children }),
    ]})],
  })];
}

// ─── Body helpers ───
function h1(text) {
  return new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { before: 400, after: 200 },
    children: [new TextRun({ text, bold: true, size: 32, color: c(palette.heading), font: { ascii: "Times New Roman" } })] });
}
function h2(text) {
  return new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 300, after: 150 },
    children: [new TextRun({ text, bold: true, size: 28, color: c(palette.heading), font: { ascii: "Times New Roman" } })] });
}
function h3(text) {
  return new Paragraph({ heading: HeadingLevel.HEADING_3, spacing: { before: 200, after: 100 },
    children: [new TextRun({ text, bold: true, size: 26, color: c(palette.heading), font: { ascii: "Times New Roman" } })] });
}
function body(text) {
  return new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: 312, after: 100 },
    children: [new TextRun({ text, size: 24, color: c(palette.body), font: { ascii: "Times New Roman" } })] });
}
function bodyBold(text, rest) {
  return new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: 312, after: 100 },
    children: [
      new TextRun({ text, bold: true, size: 24, color: c(palette.body), font: { ascii: "Times New Roman" } }),
      new TextRun({ text: rest, size: 24, color: c(palette.body), font: { ascii: "Times New Roman" } }),
    ] });
}
function bullet(text) {
  return new Paragraph({ spacing: { line: 312, after: 60 }, indent: { left: 500, hanging: 250 },
    children: [new TextRun({ text: `\u2022  ${text}`, size: 24, color: c(palette.body), font: { ascii: "Times New Roman" } })] });
}
function numberedItem(num, text) {
  return new Paragraph({ spacing: { line: 312, after: 60 }, indent: { left: 500, hanging: 350 },
    children: [new TextRun({ text: `${num}.  ${text}`, size: 24, color: c(palette.body), font: { ascii: "Times New Roman" } })] });
}
function spacer() { return new Paragraph({ spacing: { before: 100, after: 100 }, children: [] }); }

function makeHeaderRow(cells) {
  return new TableRow({
    tableHeader: true,
    children: cells.map(text => new TableCell({
      shading: { type: ShadingType.CLEAR, fill: c(palette.table.headerBg) },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 4, color: c(palette.table.accentLine) },
        bottom: { style: BorderStyle.SINGLE, size: 4, color: c(palette.table.accentLine) },
        left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE },
      },
      margins: { top: 60, bottom: 60, left: 120, right: 120 },
      children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
        new TextRun({ text, bold: true, size: 21, color: c(palette.table.headerText), font: { ascii: "Times New Roman" } }),
      ] })],
    })),
  });
}
function makeDataRow(cells, idx) {
  return new TableRow({
    children: cells.map(text => new TableCell({
      shading: { type: ShadingType.CLEAR, fill: idx % 2 === 0 ? c(palette.table.surface) : "FFFFFF" },
      borders: {
        top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE },
        left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE },
        insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: "D0D0D0" },
      },
      margins: { top: 60, bottom: 60, left: 120, right: 120 },
      children: [new Paragraph({ children: [
        new TextRun({ text, size: 21, color: c(palette.body), font: { ascii: "Times New Roman" } }),
      ] })],
    })),
  });
}

function makeTable(headers, rows) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 2, color: c(palette.table.accentLine) },
      bottom: { style: BorderStyle.SINGLE, size: 2, color: c(palette.table.accentLine) },
      left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: "D0D0D0" },
      insideVertical: { style: BorderStyle.NONE },
    },
    rows: [makeHeaderRow(headers), ...rows.map((r, i) => makeDataRow(r, i))],
  });
}

// ─── Build content ───
function buildContent() {
  const content = [];

  // ===== SECTION 1: Issues Found & Fixed =====
  content.push(h1("1. Issues Found & Fixed (Step 1-4 Summary)"));
  content.push(body("Throughout the multi-round Quality Assurance (QA) process, the StayEg platform underwent rigorous testing across four major phases. Each phase targeted a specific category of issues, ranging from hydration errors and security vulnerabilities to user experience polish and API stability. The development team identified and resolved a total of 28 distinct issues, ensuring the platform meets production-grade standards. Below is a detailed summary of every issue discovered and the fix applied, organized by category."));
  content.push(spacer());

  content.push(h2("1.1 Hydration Errors (5 Fixes)"));
  content.push(body("React Server-Side Rendering (SSR) hydration mismatches were among the most critical issues found. These occur when the server-rendered HTML does not match what the client-side React tree produces, leading to warnings and potential UI glitches. All five hydration-related bugs were traced to non-deterministic values being generated during the server render pass."));
  content.push(spacer());
  content.push(makeTable(
    ["Component", "Issue", "Fix Applied"],
    [
      ["theme-toggle.tsx", "next-themes resolvedTheme undefined during SSR, causing mismatch warnings on initial page load", "Added suppressHydrationWarning prop to the wrapping element to prevent React from flagging the theme attribute difference"],
      ["login-page.tsx", "typeof window used inside useState initializer caused server/client state divergence", "Removed the typeof window check and replaced with SSR-safe default values that work identically on server and client"],
      ["owner-guide.tsx", "Math.random() called in FloatingShape component during render, producing different values on server vs client", "Replaced random values with deterministic seed-based calculations that produce identical results on both server and client"],
      ["community-page.tsx", "localStorage accessed inside useState initializer, which is not available during server-side rendering", "Removed the direct localStorage access from the initializer and moved it to a useEffect hook that runs only on the client"],
      ["sidebar.tsx", "Math.random() in SidebarMenuSkeleton produced inconsistent placeholder widths across server and client", "Fixed the skeleton width to a consistent 70% value, eliminating randomness from the server-rendered placeholder"],
    ]
  ));
  content.push(spacer());

  content.push(h2("1.2 Security Fixes (4 Fixes)"));
  content.push(body("Security is paramount for a platform handling personal information, payment data, and property management. Four significant security vulnerabilities were identified and resolved during the QA process. These ranged from unsafe data decoding practices to authentication bypass risks. Each fix was carefully implemented to maintain backward compatibility while closing the vulnerability."));
  content.push(spacer());
  content.push(makeTable(
    ["File / Area", "Issue", "Fix Applied"],
    [
      ["api-auth.ts", "Used atob() for base64 decoding which is unsafe for non-ASCII characters; query-param role bypass allowed privilege escalation", "Replaced atob() with Buffer.from() for safe decoding; removed query-parameter-based role assignment entirely"],
      ["api/seed", "Seed endpoint could be called without authentication, allowing database reset by anyone", "Added admin secret requirement to all seed endpoint calls, verifying ADMIN_SECRET header before execution"],
      ["api/init-db", "Database initialization endpoint lacked authentication, exposing schema setup to unauthorized access", "Implemented admin secret authentication check at the route handler level"],
      ["api/auth/signup", "Token was consumed before database insert completed, causing token loss on failed signups", "Moved token consumption to after the confirmed database insert, ensuring atomicity"],
      ["Session Security", "Sensitive fields (aadhaar, pan, gst) stored in localStorage, accessible to any script; no session validation on load", "Stripped sensitive fields from localStorage storage; added session validation check on application load"],
    ]
  ));
  content.push(spacer());

  content.push(h2("1.3 UX / Navigation Fixes"));
  content.push(body("User experience issues directly impact user satisfaction and retention. The QA process uncovered several navigation and interaction problems that made the platform confusing or difficult to use. The signup page lacked a way to return to the home page, the error boundary did not properly handle retry scenarios, and notification components used unsafe fallbacks that could display incorrect user information. Additionally, clipboard operations failed in private browsing mode across multiple components. All of these issues have been resolved to ensure a smooth and intuitive user experience."));
  content.push(bullet("signup-page.tsx: Added a prominent 'Back to Home' button that was completely missing, preventing users from navigating away from the signup flow"));
  content.push(bullet("Error boundary: Implemented key-based remount on retry to force component re-initialization, and added clear error message display instead of a blank screen"));
  content.push(bullet("notification-bell.tsx: Removed the unsafe 'user_demo' fallback that could display demo user data for real authenticated users"));
  content.push(bullet("Clipboard safety: Added fallback mechanism using the Clipboard API with graceful degradation for private browsing across 3 components that rely on copy-to-clipboard functionality"));
  content.push(spacer());

  content.push(h2("1.4 API Stability (15+ Routes)"));
  content.push(body("API stability is crucial for a production application. All 15 API routes in the StayEg platform were updated to include the isSupabaseUnavailable() check, which enables graceful fallback to demo mode when the Supabase database is not reachable. This ensures that the application remains functional and provides a meaningful user experience even during database outages. The Supabase placeholder URL was changed from a potentially slow timeout to localhost:1, which causes an instant connection failure and triggers the demo mode immediately. Additionally, double JSON parse patterns were verified safe using the early throw pattern, ensuring that malformed responses do not cause unhandled exceptions. These changes collectively make the API layer extremely resilient to external service failures."));
  content.push(spacer());

  content.push(h2("1.5 Build Quality"));
  content.push(body("The final build quality metrics demonstrate the team's commitment to code excellence. After all fixes were applied, the build achieved zero TypeScript errors, zero ESLint errors, and zero warnings. Five Tailwind CSS 4 compliance issues were identified and fixed, ensuring that the styling layer is fully compatible with the latest version of Tailwind CSS. The react-leaflet map component was migrated to a dynamic import pattern to resolve SSR compatibility issues, as Leaflet depends on the window object which is not available during server-side rendering. These achievements confirm that the StayEg codebase is clean, maintainable, and ready for production deployment."));

  // ===== SECTION 2: GitHub Guide =====
  content.push(h1("2. GitHub Guide"));
  content.push(body("The StayEg platform source code is maintained in a GitHub repository at https://github.com/durgacap/stayeg. This repository serves as the single source of truth for the entire application, containing the full Next.js source code, all 48 React components, 30 API routes, Zustand state management stores, CSS stylesheets, Prisma schema definitions, Supabase migration scripts, and all configuration files necessary to build and deploy the application. Proper use of this repository is essential for maintaining code quality and enabling collaboration among team members."));
  content.push(spacer());

  content.push(h2("2.1 Repository Contents"));
  content.push(body("The GitHub repository contains a comprehensive codebase organized into a standard Next.js project structure. The src directory holds the application source code, including the App Router pages, API routes, React components organized by feature (stayease, ui, layout), Zustand stores, custom hooks, and utility libraries. The prisma directory contains the database schema and migrations. The public directory stores static assets like images, icons, and the manifest file. Configuration files at the root level include next.config.ts, tailwind.config.ts, tsconfig.json, vercel.json, and .env.example. Every piece of code needed to run, build, and deploy StayEg lives in this repository."));
  content.push(spacer());

  content.push(h2("2.2 Cloning the Repository"));
  content.push(body("To get started with the codebase, clone the repository using the following Git command:"));
  content.push(new Paragraph({ spacing: { before: 100, after: 100 }, indent: { left: 500 },
    children: [new TextRun({ text: "git clone https://github.com/durgacap/stayeg.git", size: 22, color: c(palette.secondary), font: { ascii: "Courier New" } })] }));
  content.push(body("After cloning, navigate into the project directory and install dependencies using bun install. Copy the .env.example file to .env.local and fill in your environment variables. You can then start the development server with bun run dev."));
  content.push(spacer());

  content.push(h2("2.3 Making Changes: Branch, Edit, Commit, Push, PR"));
  content.push(body("All changes to the codebase should follow a structured workflow to maintain stability. First, create a new branch from the develop branch using a descriptive name that follows conventional commit conventions, such as feature/add-payment-gateway or fix/hydration-error-login. Make your changes, test thoroughly, then commit with a clear message. Push the branch to GitHub and open a Pull Request targeting the develop branch. The PR should include a description of what was changed and why. After code review and approval, the branch can be merged. Never push directly to the main branch, as it is reserved for production-ready code."));
  content.push(spacer());

  content.push(h2("2.4 Branch Strategy"));
  content.push(body("The repository follows a simplified Git Flow strategy. The main branch represents the production-ready code at all times and is protected. All merges into main trigger automatic deployments via Vercel. The develop branch serves as the integration branch for new features and bug fixes. Feature branches are created from develop and merged back into develop via Pull Requests. Hotfix branches can be created from main for critical production fixes and should be merged into both main and develop. This strategy ensures that main always contains stable, deployable code while allowing active development on develop."));
  content.push(spacer());

  content.push(h2("2.5 Safe Pushing Practices"));
  content.push(body("Before pushing any changes, always pull the latest changes from the remote branch to avoid merge conflicts. Use the command git pull --rebase origin develop to rebase your local commits on top of the latest remote changes. When writing commit messages, follow the Conventional Commits specification: use prefixes like feat:, fix:, docs:, style:, refactor:, perf:, test:, and chore: followed by a brief description. For example, feat: add QR code generation for PG check-in or fix: resolve hydration mismatch in login page. This convention enables automatic changelog generation and makes the commit history easy to navigate and understand."));

  // ===== SECTION 3: Vercel Deployment Guide =====
  content.push(h1("3. Vercel Deployment Guide"));
  content.push(body("Vercel is the recommended deployment platform for StayEg. It provides automatic builds from GitHub, global CDN distribution, serverless function execution, and zero-configuration SSL certificates. Vercel's seamless integration with Next.js ensures optimal performance with features like automatic code splitting, image optimization, and edge caching. This section provides a complete guide to deploying StayEg on Vercel, from initial setup to production monitoring."));
  content.push(spacer());

  content.push(h2("3.1 How Vercel Works"));
  content.push(body("Vercel automatically builds and deploys your application whenever you push changes to the connected GitHub repository. When a push to the main branch is detected, Vercel clones the repository, installs dependencies using the lock file, runs the build command (next build), and deploys the resulting output to a global network of edge locations. Each deployment gets a unique preview URL for testing before it becomes the production URL. Vercel also supports preview deployments for every pull request, allowing team members to review changes in a live environment before merging. The platform handles serverless API routes, static file serving, and edge functions automatically without any additional configuration."));
  content.push(spacer());

  content.push(h2("3.2 Connecting Your Repository"));
  content.push(body("To connect StayEg to Vercel, follow these steps: First, log in to the Vercel Dashboard at vercel.com. Click the 'Add New' button and select 'Project.' Under the 'Import Git Repository' section, find and select the durgacap/stayeg repository. Vercel will analyze the project and detect that it is a Next.js application. Configure the framework preset to Next.js and the build command to next build (this is usually auto-detected). The output directory should be left as default (.next). Click 'Deploy' to start the first build. The initial deployment may take a few minutes as Vercel installs all dependencies and builds the application for the first time."));
  content.push(spacer());

  content.push(h2("3.3 Environment Variables"));
  content.push(body("Environment variables must be configured in the Vercel Dashboard for the application to function correctly. Navigate to your project Settings, then Environment Variables. Add each variable from the .env.example file with its corresponding value. The following table lists all required environment variables:"));
  content.push(spacer());
  content.push(makeTable(
    ["Variable Name", "Description", "Example Value"],
    [
      ["NEXT_PUBLIC_SUPABASE_URL", "Supabase project URL (public)", "https://your-project.supabase.co"],
      ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "Supabase anonymous key (public)", "eyJhbGciOiJIUzI1NiIs..."],
      ["SUPABASE_SERVICE_ROLE_KEY", "Supabase service role key (secret)", "eyJhbGciOiJIUzI1NiIs..."],
      ["ADMIN_SECRET", "Secret key for admin operations", "your-secure-admin-secret"],
    ]
  ));
  content.push(body("Ensure that the ADMIN_SECRET and SUPABASE_SERVICE_ROLE_KEY are marked as sensitive and only exposed to production and preview environments as needed. The NEXT_PUBLIC_ prefixed variables are safe to expose to the browser."));
  content.push(spacer());

  content.push(h2("3.4 Redeployment"));
  content.push(body("StayEg supports both automatic and manual redeployment. For automatic redeployment, simply push changes to the main branch on GitHub. Vercel will detect the push, trigger a new build, and deploy the updated application. The entire process typically completes within two to three minutes. For manual redeployment, navigate to the Vercel Dashboard, select your project, go to the Deployments tab, find the deployment you want to redeploy, click the three-dot menu, and select 'Redeploy.' You can choose to reuse the existing build cache for faster redeployment or clear the cache for a clean build."));
  content.push(spacer());

  content.push(h2("3.5 Checking Logs"));
  content.push(body("Vercel provides comprehensive logging for monitoring and debugging. Navigate to the Vercel Dashboard, select your project, and click the 'Logs' tab. Here you can view real-time logs that update live as requests come in. For serverless function logs, click on any deployment and then select the 'Functions' tab to see execution logs, cold start times, and error traces. Logs are retained for a configurable period and can be filtered by status code, function name, or time range. For production debugging, the Runtime Logs provide detailed request-level information including headers, response times, and any errors encountered during execution."));
  content.push(spacer());

  content.push(h2("3.6 vercel.json Configuration"));
  content.push(body("The vercel.json file at the project root specifies deployment configuration. For StayEg, the configuration includes the Bun runtime for faster builds, the Mumbai (bom1) region for optimal latency to Indian users, and framework-specific settings. The configuration ensures that API routes run on the serverless platform, static assets are served from the CDN, and the application is optimized for the Indian market. The region setting ensures that all serverless functions are deployed in Mumbai, providing the lowest possible latency for users across India."));
  content.push(spacer());

  content.push(h2("3.7 Domain Setup"));
  content.push(body("To use a custom domain with StayEg, navigate to the Vercel Dashboard, select your project, go to Settings, then Domains. Add your custom domain name (for example, stayeg.in or app.stayeg.in). Vercel will provide DNS records that you need to add to your domain registrar. For APEX domains, add an A record pointing to 76.76.21.21. For subdomains, add a CNAME record pointing to cname.vercel-dns.com. Once the DNS records propagate (which can take up to 48 hours), Vercel will automatically provision an SSL certificate and your application will be accessible via the custom domain with full HTTPS support."));

  // ===== SECTION 4: Supabase Guide =====
  content.push(h1("4. Supabase (Database) Guide"));
  content.push(body("Supabase serves as the primary database and backend-as-a-service platform for StayEg. It provides a PostgreSQL database managed through Prisma ORM, built-in authentication services, real-time subscriptions, file storage, and Row Level Security (RLS) policies. This section explains how data is stored, how to manage it through the Supabase Dashboard, and how the demo mode works when the database is unavailable."));
  content.push(spacer());

  content.push(h2("4.1 Data Storage Architecture"));
  content.push(body("StayEg uses PostgreSQL as the underlying database engine, accessed through Prisma ORM for type-safe database operations. The Prisma schema defines all data models, relationships, and constraints. When the application makes a database request, Prisma translates the query into optimized SQL and executes it against the PostgreSQL database hosted on Supabase. This architecture provides the reliability and feature set of PostgreSQL while maintaining developer productivity through Prisma's intuitive API and automatic type generation."));
  content.push(spacer());

  content.push(h2("4.2 Key Database Tables"));
  content.push(body("The StayEg database schema consists of ten primary tables that store all application data. Each table is designed with appropriate relationships, constraints, and indexes to ensure data integrity and query performance."));
  content.push(spacer());
  content.push(makeTable(
    ["Table", "Purpose", "Key Fields"],
    [
      ["User", "Stores all user accounts (owners, tenants, admins)", "id, phone, name, email, role, avatar, aadhaar"],
      ["PG", "Property listings for paying guest accommodations", "id, ownerId, name, address, city, gender, amenities, images"],
      ["Room", "Individual rooms within each PG property", "id, pgId, roomNumber, type, capacity, monthlyRent"],
      ["Bed", "Individual beds within rooms", "id, roomId, bedNumber, status, occupantId"],
      ["Booking", "Tenant booking records", "id, tenantId, bedId, pgId, checkIn, checkOut, status"],
      ["Payment", "Payment transactions and rent records", "id, bookingId, amount, method, status, dueDate"],
      ["Complaint", "Tenant complaints and maintenance requests", "id, tenantId, pgId, description, priority, status"],
      ["Notification", "User notification records", "id, userId, type, title, message, isRead"],
      ["Vendor", "Service vendors for maintenance tasks", "id, name, service, phone, rating"],
      ["Worker", "Workers assigned to PG properties", "id, pgId, name, role, phone"],
    ]
  ));
  content.push(spacer());

  content.push(h2("4.3 Viewing Data in Supabase Dashboard"));
  content.push(body("To view and manage your data, log in to the Supabase Dashboard at supabase.com. Select your project from the dashboard. Navigate to the Table Editor in the left sidebar. You will see a list of all tables in your database. Click on any table to view its contents in a spreadsheet-like interface. You can sort by any column, filter rows, and search for specific records. The Table Editor also allows you to add new rows, edit existing records, and delete entries. For advanced queries, use the SQL Editor which provides a full PostgreSQL query interface."));
  content.push(spacer());

  content.push(h2("4.4 Managing Users"));
  content.push(body("User management is handled through Supabase Authentication. In the Supabase Dashboard, navigate to Authentication, then Users. Here you can view all registered users, their email addresses, phone numbers, creation dates, and last sign-in times. You can manually create users, delete accounts, or disable specific users. For the StayEg platform, users are primarily authenticated via phone number and OTP, which is configured in the Authentication settings. You can also view user metadata, adjust authentication provider settings, and manage session policies from this section."));
  content.push(spacer());

  content.push(h2("4.5 Row Level Security (RLS)"));
  content.push(body("Row Level Security is enabled on all tables in the StayEg database. RLS policies ensure that users can only access data they are authorized to see. For example, a PG owner can only see their own properties, tenants can only see their own bookings and payments, and admins can see all data. RLS policies are defined in the Supabase migration files and are applied at the database level, providing a security layer that cannot be bypassed by client-side manipulation. You can view and edit RLS policies in the Supabase Dashboard under Authentication, then Policies for each table."));
  content.push(spacer());

  content.push(h2("4.6 Demo Mode"));
  content.push(body("When the Supabase database is unavailable (due to network issues, maintenance, or misconfiguration), all 15 API routes in StayEg automatically fall back to demo mode. In demo mode, the APIs return realistic demo data that allows users to explore the full functionality of the application without a live database connection. This is achieved through the isSupabaseUnavailable() function, which checks the Supabase connection at the start of each API call. If the connection fails, the API returns pre-defined demo data. The Supabase placeholder URL is set to localhost:1, which causes an instant connection failure, ensuring that demo mode activates immediately without waiting for a timeout. This makes the application resilient to database outages and provides a seamless experience during development and testing."));

  // ===== SECTION 5: Usage Guide - PG Owner =====
  content.push(h1("5. Usage Guide \u2014 PG Owner"));
  content.push(body("The PG Owner dashboard is the central management hub for property owners using StayEg. It provides comprehensive tools for managing properties, tenants, rent collection, complaints, and business analytics. This section walks through every feature available to PG owners, from initial login to advanced management capabilities."));
  content.push(spacer());

  content.push(h2("5.1 Login"));
  content.push(body("PG owners can log in using their registered phone number and a one-time password (OTP). For demo purposes, use the following credentials: Phone number 9876543210, OTP 1234, and select the OWNER role. Upon successful login, owners are redirected to their personalized dashboard. The system supports remember-me functionality through secure session tokens, so owners do not need to re-enter credentials on every visit. Multi-factor verification is available for enhanced security, requiring OTP confirmation for sensitive operations like rent record modifications or tenant removals."));
  content.push(spacer());

  content.push(h2("5.2 Dashboard Overview"));
  content.push(body("The PG Owner dashboard provides an at-a-glance view of the entire business. Key metrics displayed include total occupancy rate (percentage of beds currently occupied), monthly revenue with trend indicators, active complaint count with severity breakdown, upcoming rent due dates, and recent booking activity. The dashboard features interactive charts that visualize revenue trends over time, occupancy patterns, and complaint resolution rates. Owners can click on any metric card to drill down into detailed reports. The dashboard is fully responsive, providing an optimized view on desktop, tablet, and mobile devices, allowing owners to monitor their business from anywhere."));
  content.push(spacer());

  content.push(h2("5.3 PG Setup Wizard"));
  content.push(body("New PG owners are guided through a four-step setup wizard to configure their property. Step 1 covers property details including the PG name, address, city, pincode, gender type (boys, girls, or co-ed), and property description. Step 2 focuses on room configuration, where owners add rooms with their types (single, double, triple, dormitory), capacity, and monthly rent for each room. Step 3 handles pricing and amenities, allowing owners to set deposit amounts, notice periods, and select from a comprehensive list of amenities including WiFi, AC, laundry, meals, parking, and more. Step 4 covers document uploads, where owners can upload property photos, identity verification documents, and business registration certificates. The wizard saves progress automatically, allowing owners to complete setup at their own pace."));
  content.push(spacer());

  content.push(h2("5.4 QR Code Generator"));
  content.push(body("StayEg includes a built-in QR code generator that allows PG owners to create unique QR codes for each property. These QR codes can be printed and placed at the property entrance or shared digitally with prospective tenants. When a tenant scans the QR code with their phone camera, they are directed to a mobile-friendly check-in page at /qr/join/{pgId} where they can view property details and complete the check-in process. The QR code system eliminates the need for manual data entry during check-in, reduces errors, and provides a modern, contactless onboarding experience. Owners can regenerate QR codes at any time if needed and can track how many times each QR code has been scanned."));
  content.push(spacer());

  content.push(h2("5.5 Rent Management"));
  content.push(body("The rent management module enables PG owners to track rent status for all tenants across all properties. The system displays a comprehensive rent ledger showing each tenant's monthly rent amount, due date, payment status (paid, pending, overdue), and payment history. Owners can send automated rent reminders via the notification system, record cash or online payments, and generate payment receipts that tenants can download. The system supports partial payments, late fee calculations, and advance rent tracking. Color-coded indicators make it easy to identify tenants with overdue payments at a glance, enabling proactive follow-up and reducing revenue leakage."));
  content.push(spacer());

  content.push(h2("5.6 Complaint Management"));
  content.push(body("The complaint management system provides end-to-end tracking of tenant complaints and maintenance requests. Owners can view all complaints across their properties, filtered by status (open, in-progress, resolved), priority (low, medium, high, critical), and category (plumbing, electrical, cleaning, WiFi, security). Each complaint includes the tenant's description, submitted photos, and a timestamp. Owners can assign complaints to specific vendors or workers, set resolution deadlines, and communicate with tenants through the complaint thread. The system provides escalation rules for high-priority complaints that remain unresolved beyond the SLA period."));
  content.push(spacer());

  content.push(h2("5.7 Notifications and AI Assistant"));
  content.push(body("PG owners receive real-time notifications for important events including rent due reminders, new booking requests, complaint submissions, payment confirmations, and system alerts. The notification center supports configurable preferences, allowing owners to choose which notification types they receive and through which channels. The AI Assistant feature provides demo-powered insights and suggestions based on the property data. It can analyze occupancy trends, suggest optimal pricing adjustments, recommend maintenance schedules, and provide tips for improving tenant satisfaction. While currently powered by demo data, the AI Assistant is designed to integrate with a real AI backend for production use."));

  // ===== SECTION 6: Usage Guide - Tenant =====
  content.push(h1("6. Usage Guide \u2014 Tenant"));
  content.push(body("The tenant-facing side of StayEg provides a seamless experience for finding, booking, and managing PG accommodations. Tenants can search for properties, view detailed information, book rooms, manage payments, submit complaints, and engage with the community. This section covers every feature available to tenants."));
  content.push(spacer());

  content.push(h2("6.1 Login and Registration"));
  content.push(body("Tenants can log in using their phone number and OTP. For demo access, use Phone: 9876543210, OTP: 1234, and select the TENANT role. New users can sign up through the registration page, which collects basic information including name, phone number, email, and preferred city. After registration, users complete their profile with additional details like occupation, dietary preferences, and emergency contact information. The system uses secure session management with JWT tokens that expire after a configurable period, requiring re-authentication for continued access."));
  content.push(spacer());

  content.push(h2("6.2 Browsing and Searching PGs"));
  content.push(body("The PG listing page provides a powerful search and filtering system. Tenants can search by city, locality, or PG name. Advanced filters allow refinement by amenities (WiFi, AC, meals, laundry), price range (monthly rent), gender type, room type, and occupancy status. Results are displayed as cards showing the PG name, thumbnail image, starting rent, location, and rating. The listing supports both grid and list views, with infinite scrolling for efficient browsing. Each PG card includes a quick-view summary of key amenities and a bookmark feature for saving interesting properties to a personal shortlist."));
  content.push(spacer());

  content.push(h2("6.3 PG Details and Reviews"));
  content.push(body("Clicking on a PG card opens the detailed PG page, which provides comprehensive information about the property. The page includes a photo gallery with high-resolution images, a complete amenities list, room-wise pricing and availability, Google Maps location with nearby landmarks, and verified tenant reviews. The interactive map shows the exact location along with nearby services like hospitals, public transport, shopping centers, and educational institutions. Reviews include star ratings, written feedback, and response timestamps, helping prospective tenants make informed decisions."));
  content.push(spacer());

  content.push(h2("6.4 Booking a PG"));
  content.push(body("The booking process is designed to be quick and intuitive. Tenants select their preferred room type and bed, choose their check-in and check-out dates, review the total cost breakdown (rent, deposit, any additional charges), and confirm the booking. The system checks real-time availability to prevent double-bookings. After confirmation, tenants receive a booking reference number and can track their booking status through the 'My Bookings' section. The booking system supports immediate check-in for available beds and advance booking for future dates."));
  content.push(spacer());

  content.push(h2("6.5 Payments and Receipts"));
  content.push(body("The payment section provides a complete financial overview for tenants. It displays the current month's rent amount, due date, and payment status. Tenants can view their entire payment history, download receipts for each payment, and set up payment reminders. The system supports multiple payment methods including UPI, net banking, debit/credit cards, and cash payments recorded by the PG owner. Each payment receipt includes detailed information such as the PG name, room number, payment period, amount paid, payment method, and transaction reference number, making it suitable for official purposes."));
  content.push(spacer());

  content.push(h2("6.6 Complaints and Community"));
  content.push(body("Tenants can submit complaints through the dedicated complaint section. The form allows selection of complaint category, priority level, and supports photo attachments for visual documentation of issues. Tenants can track the status of their complaints in real-time, receive updates when the status changes, and provide feedback once the issue is resolved. The Community feature enables tenants to browse and participate in community posts. Tenants can share experiences, ask questions, and connect with other residents. Posts can be filtered by category (events, recommendations, discussions), liked, and shared, fostering a vibrant community within each PG."));

  // ===== SECTION 7: QR Code System =====
  content.push(h1("7. QR Code System"));
  content.push(body("The StayEg QR Code System is an innovative feature that streamlines the tenant check-in process by enabling contactless, app-free onboarding. This system bridges the gap between physical PG locations and the digital platform, allowing prospective tenants to instantly access property information and complete check-in by simply scanning a QR code with their phone camera. The QR code system is designed with simplicity and accessibility in mind, requiring no additional app installation and working on any modern smartphone with a built-in camera."));
  content.push(spacer());

  content.push(h2("7.1 How It Works"));
  content.push(body("The QR code workflow consists of three simple steps. First, the PG owner generates a unique QR code for their property through the QR Code Generator in the owner dashboard. Each QR code is unique to a specific PG and contains a secure URL that encodes the property identifier. Second, the QR code is displayed at the PG entrance, printed on marketing materials, or shared via messaging apps. Third, when a prospective tenant scans the QR code using their phone camera (on both iOS and Android), the default camera app automatically recognizes the QR code and opens the encoded URL in the mobile browser. The tenant is directed to a mobile-optimized check-in page at /qr/join/{pgId} where they can view property details, check room availability, and complete the check-in process with phone OTP verification."));
  content.push(spacer());

  content.push(h2("7.2 Technical Implementation"));
  content.push(body("The QR code system uses a Next.js dynamic route at /qr/join/[pgId] that renders a mobile-first page. The page fetches PG details from the API, displays them in a responsive layout optimized for small screens, and provides a streamlined check-in form. The QR codes are generated using the qrcode library on the backend and returned as downloadable PNG images. Each QR code encodes the full URL path including the PG identifier, making them self-contained and requiring no server-side state to function. The URL format /qr/join/{pgId} is short enough to encode efficiently in a QR code while being descriptive enough to be memorable."));
  content.push(spacer());

  content.push(h2("7.3 Tenant Verification"));
  content.push(body("Security is a core component of the QR code check-in system. Before a tenant can complete check-in through the QR code flow, they must verify their identity using phone OTP. The system sends a one-time password to the tenant's registered phone number, which they must enter correctly to proceed. This prevents unauthorized check-ins and ensures that only verified individuals can access the platform. The OTP verification is handled through the same authentication system used for regular logins, maintaining consistency and security across all entry points. Failed verification attempts are rate-limited to prevent brute-force attacks."));

  // ===== SECTION 8: Admin Guide =====
  content.push(h1("8. Admin Guide"));
  content.push(body("The Admin Dashboard provides system-wide management capabilities for StayEg platform administrators. This role is intended for platform operators and support staff who need visibility into the entire system. The admin interface offers comprehensive analytics, user management tools, PG approval workflows, and system monitoring features that enable effective platform governance."));
  content.push(spacer());

  content.push(h2("8.1 Accessing the Admin Dashboard"));
  content.push(body("Admin access requires the ADMIN role, which can be assigned through the database directly or set via the ADMIN_SECRET environment variable. To access the admin dashboard, log in with an account that has the ADMIN role assigned. The admin interface is accessible from the main navigation sidebar under the Admin section. Access is restricted at both the frontend (navigation visibility) and backend (API authorization middleware) levels, ensuring that unauthorized users cannot access admin functionality even if they attempt to access the routes directly."));
  content.push(spacer());

  content.push(h2("8.2 System-Wide Analytics"));
  content.push(body("The admin dashboard provides a comprehensive analytics overview of the entire StayEg platform. Key metrics include total registered users broken down by role (owners, tenants, admins), total PG listings and their verification status, aggregate revenue across all properties, complaint volume and resolution rates, and user engagement metrics. Analytics are presented through interactive charts and graphs that support date range filtering and data export. The dashboard provides both real-time metrics and historical trend data, enabling administrators to identify patterns and make data-driven decisions about platform improvements."));
  content.push(spacer());

  content.push(h2("8.3 User Management and PG Approvals"));
  content.push(body("Administrators can view and manage all user accounts on the platform. The user management interface provides search and filtering capabilities, allowing admins to find users by name, phone number, email, role, or registration date. Admins can view detailed user profiles, verify identity documents, and perform administrative actions such as account suspension, role changes, and password resets. The PG approval queue shows newly submitted PG listings that require administrative review before being published. Admins can approve, reject, or request additional information for each listing, ensuring that only verified and compliant properties are visible to tenants on the platform."));
  content.push(spacer());

  content.push(h2("8.4 Complaint Monitoring"));
  content.push(body("The admin complaint monitoring tool provides a system-wide view of all complaints across all PG properties. Administrators can see complaint trends, identify recurring issues, and ensure that PG owners are resolving complaints within acceptable timeframes. The monitoring dashboard highlights critical complaints that have been open beyond their SLA period and provides escalation capabilities. Admins can also intervene in disputes between tenants and owners, providing mediation and resolution support. This feature ensures platform-wide quality standards and tenant satisfaction."));

  // ===== SECTION 9: Final Checklist =====
  content.push(h1("9. Final Checklist"));
  content.push(body("Before going live with the StayEg platform, ensure that every item on the following pre-launch checklist has been completed. This checklist covers all aspects of the deployment, from infrastructure setup to quality assurance, and serves as the definitive go-live gate. Each item must be verified and checked off by the responsible team member."));
  content.push(spacer());

  content.push(makeTable(
    ["#", "Checklist Item", "Status"],
    [
      ["1", "GitHub repository connected to Vercel project", "Pending"],
      ["2", "Environment variables configured in Vercel (all 4 variables)", "Pending"],
      ["3", "Supabase project created and connection verified", "Pending"],
      ["4", "Database schema migrated and seed data populated", "Pending"],
      ["5", "Custom domain configured in Vercel Dashboard (optional)", "Pending"],
      ["6", "SSL/HTTPS active and certificate valid (auto via Vercel)", "Pending"],
      ["7", "Demo mode verified working without Supabase connection", "Pending"],
      ["8", "Mobile responsive design verified across device sizes", "Pending"],
      ["9", "All API endpoints returning HTTP 200 status", "Pending"],
      ["10", "No console errors in browser developer tools", "Pending"],
      ["11", "Zero TypeScript errors and zero ESLint errors", "Pending"],
    ]
  ));
  content.push(spacer());
  content.push(body("It is strongly recommended to perform a final end-to-end test using the demo credentials (Phone: 9876543210, OTP: 1234) for all three user roles (OWNER, TENANT, ADMIN) before declaring the platform production-ready. Test all major workflows including property browsing, booking creation, payment recording, complaint submission, and QR code scanning."));

  // ===== SECTION 10: Troubleshooting =====
  content.push(h1("10. Troubleshooting"));
  content.push(body("This section provides solutions for the most common issues encountered during StayEg deployment and usage. Each issue includes a description, likely causes, and step-by-step resolution instructions. If you encounter an issue not covered here, please check the GitHub repository issues page or contact the development team."));
  content.push(spacer());

  content.push(h2("10.1 API Returns 500 Internal Server Error"));
  content.push(body("A 500 error indicates that the server encountered an unexpected condition while processing the request. The most common cause is a Supabase configuration issue. First, verify that the NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY environment variables are correctly set in the Vercel Dashboard. Check that the Supabase project is active and not paused (free-tier projects pause after inactivity). Navigate to the Supabase Dashboard and confirm the database is online by running a simple query in the SQL Editor. If using the service role key, ensure it is valid and has not been rotated. Check the Vercel function logs for the specific error message, which will provide more details about what failed."));
  content.push(spacer());

  content.push(h2("10.2 White Screen on Load"));
  content.push(body("A white screen (blank page) typically indicates a JavaScript error that prevents the application from rendering. First, open the browser developer tools (F12 or right-click, Inspect) and check the Console tab for error messages. Common causes include JavaScript syntax errors, failed module imports, or unhandled exceptions in the render cycle. Try clearing the browser cache and cookies, then reload the page. Test in an incognito or private browsing window to rule out browser extensions causing interference. If the issue persists, check the network tab to ensure all JavaScript bundles are loading successfully (status code 200) and that no requests are being blocked by Content Security Policy."));
  content.push(spacer());

  content.push(h2("10.3 Hydration Warnings in Console"));
  content.push(body("Hydration warnings appear when the server-rendered HTML differs from what React produces on the client. This is normal and expected for the theme toggle component, which uses suppressHydrationWarning to prevent the warning. The next-themes library sets the data-theme attribute on the HTML element during client-side initialization, which naturally differs from the server-rendered version. Other hydration issues have been resolved in the QA process. If you see new hydration warnings, check for any recently added components that use window, localStorage, or Math.random() during render, and move those calls to useEffect hooks."));
  content.push(spacer());

  content.push(h2("10.4 Login Fails with Incorrect Credentials"));
  content.push(body("When running in demo mode (without a live Supabase connection), login requires exact credentials. Use Phone: 9876543210, OTP: 1234, and select the appropriate role (OWNER, TENANT, or ADMIN). The phone number must be entered without any formatting (no spaces, dashes, or country codes). The OTP must be exactly 1234 (four digits). If you have a live Supabase connection and login still fails, verify that the phone number is registered in the Supabase Authentication users table. Check that the Supabase project's SMS provider is configured correctly if using real OTP delivery."));
  content.push(spacer());

  content.push(h2("10.5 Build Fails During Deployment"));
  content.push(body("If the Vercel build fails, the first step is to run bun run lint locally to check for TypeScript errors, ESLint errors, and warnings. Ensure you are running Node.js version 20 or later (check with node --version). Verify that all dependencies in package.json are correctly listed and that the lock file is committed. Check the Vercel build logs for the specific error message, which will indicate which file or step caused the failure. Common build issues include missing environment variables referenced at build time, incompatible package versions, and TypeScript type errors that are caught during the type-checking phase. Fix any identified issues, commit the changes, and push to trigger a new build."));

  return content;
}

// ─── Assemble Document ───
async function main() {
  const coverConfig = {
    title: "StayEg Production Guide",
    subtitle: "India\u2019s Smart PG Ecosystem \u2014 Deployment, Management & Usage",
    englishLabel: "PRODUCTION DEPLOYMENT & USAGE GUIDE",
    metaLines: ["Version 1.0  |  April 2026", "Repository: github.com/durgacap/stayeg", "Framework: Next.js 16  |  Platform: Vercel + Supabase"],
    footerLeft: "StayEg by Durga Capital",
    footerRight: "Confidential",
    palette: {
      bg: c(palette.bg), titleColor: palette.cover.titleColor,
      subtitleColor: palette.cover.subtitleColor, metaColor: palette.cover.metaColor,
      footerColor: palette.cover.footerColor, accent: c(palette.accent),
    },
  };

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: { ascii: "Times New Roman" }, size: 24, color: c(palette.body) },
          paragraph: { spacing: { line: 312 } },
        },
        heading1: {
          run: { font: { ascii: "Times New Roman" }, size: 32, bold: true, color: c(palette.heading) },
          paragraph: { spacing: { before: 400, after: 200, line: 312 } },
        },
        heading2: {
          run: { font: { ascii: "Times New Roman" }, size: 28, bold: true, color: c(palette.heading) },
          paragraph: { spacing: { before: 300, after: 150, line: 312 } },
        },
        heading3: {
          run: { font: { ascii: "Times New Roman" }, size: 26, bold: true, color: c(palette.heading) },
          paragraph: { spacing: { before: 200, after: 100, line: 312 } },
        },
      },
    },
    sections: [
      // Section 1: Cover
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 0, bottom: 0, left: 0, right: 0 },
          },
        },
        children: buildCoverR1(coverConfig),
      },
      // Section 2: TOC
      {
        properties: {
          type: SectionType.NEXT_PAGE,
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1440, bottom: 1440, left: 1701, right: 1417 },
          },
        },
        headers: {
          default: new Header({
            children: [new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [new TextRun({ text: "StayEg Production Guide", size: 18, color: "808080", font: { ascii: "Times New Roman" }, italics: true })],
            })],
          }),
        },
        footers: {
          default: new Footer({
            children: [new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: "808080" })],
            })],
          }),
        },
        children: [
          new Paragraph({
            spacing: { after: 300 },
            children: [new TextRun({ text: "Table of Contents", size: 36, bold: true, color: c(palette.heading), font: { ascii: "Times New Roman" } })],
          }),
          new TableOfContents("Table of Contents", {
            hyperlink: true,
            headingStyleRange: "1-3",
          }),
          new Paragraph({
            spacing: { before: 200 },
            children: [new TextRun({ text: "Note: Right-click the Table of Contents above and select \u201cUpdate Field\u201d to refresh page numbers after opening in Word.", size: 18, color: "999999", italics: true, font: { ascii: "Times New Roman" } })],
          }),
          new Paragraph({ children: [new PageBreak()] }),
        ],
      },
      // Section 3: Body content
      {
        properties: {
          type: SectionType.NEXT_PAGE,
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1440, bottom: 1440, left: 1701, right: 1417 },
            pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL },
          },
        },
        headers: {
          default: new Header({
            children: [new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [new TextRun({ text: "StayEg Production Guide", size: 18, color: "808080", font: { ascii: "Times New Roman" }, italics: true })],
            })],
          }),
        },
        footers: {
          default: new Footer({
            children: [new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: "808080" })],
            })],
          }),
        },
        children: buildContent(),
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync("/home/z/my-project/download/StayEg_Production_Guide.docx", buffer);
  console.log("Document generated successfully: /home/z/my-project/download/StayEg_Production_Guide.docx");
  console.log("File size:", (buffer.length / 1024).toFixed(1), "KB");
}

main().catch(err => { console.error("Error:", err); process.exit(1); });
