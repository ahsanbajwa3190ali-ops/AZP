import fs from 'node:fs';
import path from 'node:path';
import { buildZipArchive, type ZipEntry } from './zipBuilder.ts';

export type ExportModuleName = 'website' | 'studio' | 'admin' | 'all';

interface ModuleDescriptor {
  pkgName: string;
  title: string;
  description: string;
  defaultPort: number;
  appImport: string;
  files: string[];
  includeAssets: boolean;
}

const SHARED_FILES = [
  'tsconfig.json',
  'firebase-applet-config.json',
  'src/index.css',
  'src/types/azp.ts',
  'src/lib/apiConfig.ts',
  'src/lib/firebase.ts',
  'src/lib/azpService.ts',
  'src/lib/formatters.ts',
  'src/lib/theme.ts',
  'src/components/ErrorBoundary.tsx',
  'src/components/ModuleFooter.tsx',
  'src/components/ThemeControl.tsx',
  'src/components/ExportsModal.tsx',
];

const MODULE_DESCRIPTORS: Record<ExportModuleName, ModuleDescriptor> = {
  website: {
    pkgName: 'azp-website',
    title: 'AZP — Video Sharing, Discovery & Player',
    description:
      'AZP public video streaming website with Shorts, watch view, mouse-reactive player, and Google Auth.',
    defaultPort: 5173,
    appImport: './apps/website/WebsiteApp.tsx',
    files: [
      ...SHARED_FILES,
      'src/apps/website/WebsiteApp.tsx',
      'src/components/WebsiteSection.tsx',
      'src/components/WatchView.tsx',
      'src/components/ShortsView.tsx',
      'src/components/VideoCard.tsx',
      'src/components/AZPPlayer.tsx',
    ],
    includeAssets: true,
  },
  studio: {
    pkgName: 'azp-studio',
    title: 'AZP Studio — Creator Upload & Channel Console',
    description:
      'AZP Creator Studio for uploading videos and Shorts, editing metadata, and managing channels.',
    defaultPort: 5174,
    appImport: './apps/studio/StudioApp.tsx',
    files: [
      ...SHARED_FILES,
      'src/apps/studio/StudioApp.tsx',
      'src/components/StudioSection.tsx',
    ],
    includeAssets: true,
  },
  admin: {
    pkgName: 'azp-admin',
    title: 'AZP Admin — Moderation & Platform Governance',
    description:
      'AZP Admin Panel for moderating content, managing channels, and monitoring the 12-slot backend API key pool.',
    defaultPort: 5175,
    appImport: './apps/admin/AdminApp.tsx',
    files: [
      ...SHARED_FILES,
      'src/apps/admin/AdminApp.tsx',
      'src/components/AdminSection.tsx',
    ],
    includeAssets: false,
  },
  all: {
    pkgName: 'azp-all-in-one',
    title: 'AZP — Full Platform (Website, Studio & Admin)',
    description:
      'Complete AZP video sharing platform with Website, Creator Studio, and Admin Panel unified inside one root index.html.',
    defaultPort: 5173,
    appImport: './App.tsx',
    files: [
      ...SHARED_FILES,
      'src/App.tsx',
      'src/components/WebsiteSection.tsx',
      'src/components/WatchView.tsx',
      'src/components/ShortsView.tsx',
      'src/components/VideoCard.tsx',
      'src/components/AZPPlayer.tsx',
      'src/components/StudioSection.tsx',
      'src/components/AdminSection.tsx',
    ],
    includeAssets: true,
  },
};

function buildRootIndexHtml(desc: ModuleDescriptor): string {
  return `<!doctype html>
<html lang="en" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>${desc.title}</title>
    <meta name="description" content="${desc.description}" />
    <meta property="og:title" content="${desc.title}" />
    <meta property="og:description" content="${desc.description}" />
    <meta property="og:type" content="website" />
    <meta name="theme-color" content="#09090b" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Outfit:wght@500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
      rel="stylesheet"
    />
  </head>
  <body class="bg-zinc-50 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-100 antialiased selection:bg-amber-500/25 selection:text-amber-500">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;
}

function buildStandaloneMainTsx(desc: ModuleDescriptor): string {
  return `import { createRoot } from 'react-dom/client';
import App from '${desc.appImport}';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);
`;
}

function buildStandalonePackageJson(desc: ModuleDescriptor): string {
  return JSON.stringify(
    {
      name: desc.pkgName,
      private: true,
      version: '1.0.0',
      type: 'module',
      scripts: {
        dev: `vite --port ${desc.defaultPort}`,
        build: 'vite build',
        preview: `vite preview --port ${desc.defaultPort}`,
        lint: 'tsc --noEmit',
      },
      dependencies: {
        '@tailwindcss/vite': '^4.3.3',
        '@vitejs/plugin-react': '^6.1.1',
        firebase: '^13.5.0',
        'lucide-react': '^0.546.0',
        motion: '^12.23.24',
        react: '^19.0.1',
        'react-dom': '^19.0.1',
        vite: '^8.3.0',
      },
      devDependencies: {
        '@types/node': '^22.14.0',
        '@types/react': '^19.3.0',
        '@types/react-dom': '^19.3.0',
        autoprefixer: '^10.4.21',
        tailwindcss: '^4.3.3',
        typescript: '^7.0.2',
      },
    },
    null,
    2,
  );
}

function buildStandaloneViteConfig(): string {
  return `import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'copy-unbundled-src-assets',
      apply: 'build',
      closeBundle(error?: Error): void {
        if (error) return;
        const distDir = path.resolve(__dirname, 'dist');
        const srcAssets = path.resolve(__dirname, 'src/assets');
        const distAssets = path.resolve(distDir, 'src/assets');
        if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
          fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
        }
      },
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
`;
}

function buildStandaloneEnvExample(backendBaseUrl: string): string {
  const cleanApi = backendBaseUrl.replace(/\/+$/, '');
  return `# Shared AZP Backend API (streams, uploads, 12-slot key pool, metadata helper)
VITE_API_BASE_URL="${cleanApi}"

# Cross-module links so Website, Studio, and Admin connect seamlessly
VITE_WEBSITE_URL="http://localhost:5173"
VITE_STUDIO_URL="http://localhost:5174"
VITE_ADMIN_URL="http://localhost:5175"
`;
}

function buildReadme(moduleName: ExportModuleName, desc: ModuleDescriptor, backendBaseUrl: string): string {
  return `# ${desc.title}

Standalone AZP module package with \`index.html\` at the root.
All three AZP modules (**Website**, **Creator Studio**, and **Admin Panel**) share the same Firebase Firestore database, Google Authentication, and central AZP Express API backend so uploads, moderation, channels, likes, and comments stay synchronized in real time.

## Quick Start

1. Install dependencies:
   \`\`\`bash
   npm install
   \`\`\`
2. Copy \`.env.example\` to \`.env\` and confirm the connected URLs:
   - \`VITE_API_BASE_URL\`: Central AZP backend URL (default: \`${backendBaseUrl}\`)
   - \`VITE_WEBSITE_URL\`: Website URL (default: \`http://localhost:5173\`)
   - \`VITE_STUDIO_URL\`: Creator Studio URL (default: \`http://localhost:5174\`)
   - \`VITE_ADMIN_URL\`: Admin Panel URL (default: \`http://localhost:5175\`)
3. Start this standalone module (\`${moduleName}\`):
   \`\`\`bash
   npm run dev
   \`\`\`
4. Open \`http://localhost:${desc.defaultPort}\` in your browser (served from \`index.html\`).
`;
}

export function buildModuleZip(
  rootDir: string,
  moduleName: ExportModuleName,
  backendBaseUrl: string,
): { filename: string; buffer: Buffer } {
  const desc = MODULE_DESCRIPTORS[moduleName];
  const entries: ZipEntry[] = [
    { name: 'index.html', content: buildRootIndexHtml(desc) },
    { name: 'src/main.tsx', content: buildStandaloneMainTsx(desc) },
    { name: 'package.json', content: buildStandalonePackageJson(desc) },
    { name: 'vite.config.ts', content: buildStandaloneViteConfig() },
    { name: '.env.example', content: buildStandaloneEnvExample(backendBaseUrl) },
    { name: 'README.md', content: buildReadme(moduleName, desc, backendBaseUrl) },
  ];

  for (const relPath of desc.files) {
    const absPath = path.resolve(rootDir, relPath);
    if (!absPath.startsWith(rootDir + path.sep) || !fs.existsSync(absPath)) {
      continue;
    }
    entries.push({
      name: relPath,
      content: fs.readFileSync(absPath),
    });
  }

  if (desc.includeAssets) {
    const assetsDir = path.resolve(rootDir, 'src/assets/images');
    if (fs.existsSync(assetsDir)) {
      for (const file of fs.readdirSync(assetsDir)) {
        const absImg = path.resolve(assetsDir, file);
        if (absImg.startsWith(assetsDir + path.sep) && fs.statSync(absImg).isFile()) {
          entries.push({
            name: `src/assets/images/${file}`,
            content: fs.readFileSync(absImg),
          });
        }
      }
    }
  }

  return {
    filename: `${desc.pkgName}.zip`,
    buffer: buildZipArchive(entries),
  };
}
