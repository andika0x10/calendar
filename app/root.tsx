import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";

import type { Route } from "./+types/root";
import "./app.css";

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous",
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@300;400;500;600;700&display=swap",
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="bg-white text-black">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body className="bg-white text-black font-sans antialiased selection:bg-black selection:text-white">
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let message = "Something went wrong";
  let details = "This view could not be loaded right now.";
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? "404" : `Error ${error.status}`;
    details =
      error.status === 404
        ? "The page you are looking for does not exist."
        : error.statusText || details;
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <main className="min-h-screen bg-white flex items-center justify-center px-8">
      <div className="max-w-lg w-full border border-[#E6E6E6] p-10 relative">
        <span className="figma-handle -top-[3.5px] -left-[3.5px]" />
        <span className="figma-handle -top-[3.5px] -right-[3.5px]" />
        <span className="figma-handle -bottom-[3.5px] -left-[3.5px]" />
        <span className="figma-handle -bottom-[3.5px] -right-[3.5px]" />
        <h1 className="text-5xl font-semibold tracking-[-0.04em] leading-none text-black">
          {message}
        </h1>
        <p className="mt-4 text-sm font-light text-[#666666]">{details}</p>
        <a
          href="/week"
          className="inline-flex items-center mt-8 px-5 py-2.5 rounded-full bg-black text-white text-sm font-medium hover:bg-[#222222] transition-colors"
        >
          Back to calendar
        </a>
        {stack && (
          <pre className="mt-8 p-4 bg-[#F7F7F7] border border-[#E6E6E6] text-xs font-mono text-[#666666] overflow-x-auto">
            <code>{stack}</code>
          </pre>
        )}
      </div>
    </main>
  );
}
