import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import CardDetail from "./pages/CardDetail";
import Catalog from "./pages/Catalog";
import Home from "./pages/Home";
import NotFound from "./pages/NotFound";
import Staff from "./pages/Staff";
import Scan from "./pages/Scan";
import ScanHistory from "./pages/ScanHistory";

function Router() {
  return <Switch>
    <Route path="/" component={Home} />
    <Route path="/catalog" component={Catalog} />
    <Route path="/catalog/:slug" component={CardDetail} />
    <Route path="/staff" component={Staff} />
    <Route path="/scan" component={Scan} />
    <Route path="/scan-history" component={ScanHistory} />
    <Route path="/404" component={NotFound} />
    <Route component={NotFound} />
  </Switch>;
}

export default function App() {
  return <ErrorBoundary><ThemeProvider defaultTheme="dark"><TooltipProvider><Toaster /><Router /></TooltipProvider></ThemeProvider></ErrorBoundary>;
}
