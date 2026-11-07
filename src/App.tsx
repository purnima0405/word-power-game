import type { ComponentType } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Home } from './screens/Home';
import { Learn } from './screens/Learn';
import { ProgressScreen } from './screens/Progress';
import { QuickPlay } from './screens/QuickPlay';
import { RootEntry, RootStudy, RootsIndex } from './screens/Roots';
import { Review } from './screens/Review';
import { SessionResults } from './screens/SessionResults';
import { SessionRoute } from './screens/SessionPlayer';
import { SettingsScreen } from './screens/Settings';
import { VocabMap } from './screens/VocabMap';
import { Welcome } from './screens/Welcome';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="learn" element={<Learn />} />
        <Route path="learn/roots" element={<RootsIndex />} />
        <Route path="learn/roots/:id" element={<RootEntry />} />
        <Route path="learn/roots/:id/study" element={<RootStudy />} />
        <Route path="review" element={<FreshOnEachVisit screen={Review} />} />
        <Route path="play" element={<FreshOnEachVisit screen={QuickPlay} />} />
        <Route path="map" element={<VocabMap />} />
        <Route path="progress" element={<ProgressScreen />} />
        <Route path="settings" element={<SettingsScreen />} />
        <Route path="welcome" element={<Welcome />} />
        <Route path="session/:number/results" element={<SessionResults />} />
      </Route>
      {/* Sessions are a focused, full-screen experience. */}
      <Route path="session/:number" element={<SessionRoute />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

/**
 * Review and Quick Play keep a round in component state. Following a link to the page — even
 * from the page itself, like "Back to Quick Play" — should return to its overview, so the
 * screen is mounted afresh for each navigation (each has its own location key).
 */
function FreshOnEachVisit({ screen: Screen }: { screen: ComponentType }) {
  return <Screen key={useLocation().key} />;
}

export default function App() {
  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  );
}
