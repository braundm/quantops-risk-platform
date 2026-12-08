import { useEffect, useState } from "react";

import { EmptyState, ErrorState, LoadingState } from "./components/Primitives";
import { Shell } from "./components/Shell";
import { AssistantDock } from "./components/AssistantDock";
import { summarizeAssistantAccount } from "./lib/assistantAccount";
import { localSession } from "./lib/localLogin";
import { readStockUsers } from "./lib/stockUsers";
import { readXtbAccounts, xtbKey } from "./lib/xtbAccounts";
import {
  localDemoAdapter,
  parseDemoMode,
  type DemoMode,
  type DemoResult,
} from "./data/demoAdapter";
import { ArchitecturePage } from "./pages/ArchitecturePage";
import { DashboardPage } from "./pages/DashboardPage";
import { EvidencePage } from "./pages/EvidencePage";
import { ForecastPage } from "./pages/ForecastPage";
import { LandingPage } from "./pages/LandingPage";
import { MethodologyPage } from "./pages/MethodologyPage";
import { AuditPage, MarketPage, ModelsPage } from "./pages/OperationalPages";
import { PipelinePage } from "./pages/PipelinePage";
import { PortfolioPage } from "./pages/PortfolioPage";
import { ScenarioPage } from "./pages/ScenarioPage";
import { RetailPage } from "./pages/RetailPage";
import { InvestorPage } from "./pages/InvestorPage";
import { StocksPage } from "./pages/StocksPage";
import { TreasuryPage } from "./pages/TreasuryPage";
import { BrokerCatalogPage } from "./pages/BrokerCatalogPage";

type DataRoute = "dashboard" | "portfolio" | "scenarios" | "pipelines" | "evidence" | "briefs" | "market";

type ResourceState =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: string }
  | { readonly kind: "ready"; readonly result: DemoResult };

function useDemoData(mode: DemoMode): ResourceState {
  const [state, setState] = useState<ResourceState>({ kind: "loading" });

  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });
    void localDemoAdapter
      .load(mode)
      .then((result) => {
        if (active) setState({ kind: "ready", result });
      })
      .catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : "An unknown local adapter error occurred.";
        setState({ kind: "error", message });
      });
    return () => {
      active = false;
    };
  }, [mode]);

  return state;
}

function DataPage({ mode, route }: { readonly mode: DemoMode; readonly route: DataRoute }) {
  const resource = useDemoData(mode);
  if (resource.kind === "loading") return <LoadingState />;
  if (resource.kind === "error") return <ErrorState message={resource.message} />;
  if (resource.result.data === null) return <EmptyState />;

  switch (route) {
    case "dashboard":
      return <DashboardPage result={resource.result} />;
    case "portfolio":
      return <PortfolioPage result={resource.result} />;
    case "scenarios":
      return <ScenarioPage result={resource.result} />;
    case "pipelines":
      return <PipelinePage result={resource.result} />;
    case "evidence":
    case "briefs":
      return <EvidencePage result={resource.result} />;
    case "market":
      return <MarketPage result={resource.result} />;
  }
}

function routeFor(path: string): DataRoute | "methodology" | "architecture" | "models" | "audit" | "forecast" | "not-found" {
  if (path === "/dashboard") return "dashboard";
  if (path === "/pipelines") return "pipelines";
  if (path === "/evidence") return "evidence";
  if (path === "/market") return "market";
  if (path === "/models") return "models";
  if (path === "/audit") return "audit";
  if (path === "/forecast") return "forecast";
  if (path === "/methodology") return "methodology";
  if (path === "/architecture") return "architecture";
  if (/^\/portfolios\/[^/]+\/scenarios\/?$/.test(path)) return "scenarios";
  if (/^\/portfolios\/[^/]+\/briefs\/?$/.test(path)) return "briefs";
  if (/^\/portfolios\/[^/]+\/?$/.test(path)) return "portfolio";
  return "not-found";
}

function NotFoundPage() {
  return (
    <section className="resource-state">
      <span className="empty-mark" aria-hidden="true">404</span>
      <h1>View not found</h1>
      <p>The requested Tangwesta route is not part of this demo.</p>
      <a className="button button-primary" href="/dashboard">Open dashboard</a>
    </section>
  );
}

function AppRoute() {
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  if (import.meta.env.VITE_TANGWESTA_STATIC_DEMO === "1") {
    if (["/investor", "/personal", "/treasury", "/forecast", "/instruments"].includes(path)) {
      return <Shell path={path}><section className="resource-state"><h1>Unavailable in the static demo</h1><p>This feature needs the Tangwesta API. Do not upload private data to this preview.</p><a className="button button-primary" href="/dashboard">Open synthetic dashboard</a></section></Shell>;
    }
  }
  if (path === "/" || path === "/stocks") return <StocksPage />;
  if (path === "/investor") return <InvestorPage />;
  if (path === "/personal") return <RetailPage />;
  if (path === "/research") return <LandingPage />;
  if (path === "/treasury") return <Shell path={path}><TreasuryPage /></Shell>;
  if (path === "/instruments") return <Shell path={path}><BrokerCatalogPage /></Shell>;

  const route = routeFor(path);
  const content = (() => {
    switch (route) {
      case "methodology":
        return <MethodologyPage />;
      case "architecture":
        return <ArchitecturePage />;
      case "models":
        return <ModelsPage />;
      case "audit":
        return <AuditPage />;
      case "forecast":
        return <ForecastPage />;
      case "not-found":
        return <NotFoundPage />;
      default:
        return <DataPage mode={parseDemoMode(window.location.search)} route={route} />;
    }
  })();

  return <Shell path={path}>{content}</Shell>;
}

function SessionAssistantDock() {
  try {
    const id = localSession();
    if (!id) return null;
    const profile = readStockUsers().users.find(user => user.id === id && user.credentials);
    if (!profile) return null;
    const preview = import.meta.env.VITE_TANGWESTA_STATIC_DEMO === "1";
    const accounts = preview ? null : readXtbAccounts(localStorage.getItem(xtbKey(id)));
    const selected = accounts?.accounts.find(account => account.id === accounts.selected);
    return <AssistantDock profileId={id} account={selected ? summarizeAssistantAccount(selected, null, null) : undefined}
      allowServer={!preview && !profile.demo_origin} />;
  } catch {
    return null;
  }
}

export function App() {
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  return <><AppRoute />{path !== "/" && path !== "/stocks" && <SessionAssistantDock />}</>;
}
