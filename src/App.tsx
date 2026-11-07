import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Home } from './screens/Home';
import { Learn } from './screens/Learn';
import { QuickPlay } from './screens/QuickPlay';
import { RootEntry, RootStudy, RootsIndex } from './screens/Roots';
import { Review } from './screens/Review';
import { SessionResults } from './screens/SessionResults';
import { SessionRoute } from './screens/SessionPlayer';
import { SettingsScreen } from './screens/Settings';
import { VocabMap } from './screens/VocabMap';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="learn" element={<Learn />} />
        <Route path="learn/roots" element={<RootsIndex />} />
        <Route path="learn/roots/:id" element={<RootEntry />} />
        <Route path="learn/roots/:id/study" element={<RootStudy />} />
        <Route path="review" element={<Review />} />
        <Route path="play" element={<QuickPlay />} />
        <Route path="map" element={<VocabMap />} />
        <Route path="settings" element={<SettingsScreen />} />
        <Route path="session/:number/results" element={<SessionResults />} />
      </Route>
      {/* Sessions are a focused, full-screen experience. */}
      <Route path="session/:number" element={<SessionRoute />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  );
}
