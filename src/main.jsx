import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import Dashboard from './Dashboard.jsx';
import LandingPage from './LandingPage.jsx';
import ProjectLandingPage from './ProjectLandingPage.jsx';
import CustomerPortal from './CustomerPortal.jsx';
import { lazy, Suspense } from 'react';
const QuotePage = lazy(() => import('./QuotePage.jsx'));
import './style.css';

const dashboardPaths = ['/dashboard', '/bookings', '/plot_lists', '/users', '/layout_landing', '/create_plots', '/emi', '/quotations'];
const mapRoutes = new Set(['velavan_nagar', 'saraswathi_garden', 'shanmuga_avenue', 'meenakshi_garden_phase1', 'meenakshi_garden_phase2', 'grace_city', 'sivagangai_farm_land', 'poonchuthi_farm_land']);
const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
const isDashboard = dashboardPaths.includes(currentPath);
const routeParts = currentPath.split('/').filter(Boolean);
const routeId = routeParts[0] || '';
const isProjectRoute = routeParts.length === 1 && mapRoutes.has(routeId);
const isMapRoute = routeParts.length === 2 && mapRoutes.has(routeId) && routeParts[1] === 'layout';
const isCustomProjectRoute = routeParts.length === 1 && !isDashboard && !isProjectRoute && currentPath !== '/' && currentPath !== '/customer';
// Created projects follow the same flow as the built-in ones: /slug = landing page, /slug/layout = plot map.
const isCustomMapRoute = routeParts.length === 2 && routeParts[1] === 'layout' && !mapRoutes.has(routeId);
const findCustomProject = () => fetch('/api/projects', { cache: 'no-store' })
  .then(async response => {
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) throw new Error('Project registry unavailable');
    const project = (data.projects || []).find(item => item.customProjectId != null &&
      (item.slug === routeId || item.route === '/' + routeId));
    if (!project?.geometry?.P?.length) throw new Error('Project not found');
    return project;
  });
const root = createRoot(document.getElementById('root'));

if (routeParts[0] === 'q' && routeParts.length === 2) {
  // The plot map locks page scrolling (body overflow hidden); the quotation is a normal scrolling page.
  document.documentElement.classList.add('qp-scroll'); document.body.classList.add('qp-scroll');
  root.render(<StrictMode><Suspense fallback={<main className="qp qp-state"><p>Opening your quotation…</p></main>}><QuotePage token={routeParts[1]} /></Suspense></StrictMode>);
} else if (currentPath === '/') {
  root.render(<StrictMode><LandingPage /></StrictMode>);
} else if (currentPath === '/customer') {
  root.render(<StrictMode><CustomerPortal /></StrictMode>);
} else if (isDashboard) {
  root.render(<StrictMode><Dashboard /></StrictMode>);
} else if (isProjectRoute) {
  root.render(<StrictMode><ProjectLandingPage projectSlug={routeId} /></StrictMode>);
} else if (isMapRoute) {
  root.render(<StrictMode><App projectSlug={routeId} /></StrictMode>);
} else if (isCustomProjectRoute || isCustomMapRoute) {
  root.render(<StrictMode><main className="project-load-state"><div>Loading project…</div></main></StrictMode>);
  findCustomProject()
    .then(project => root.render(<StrictMode>{isCustomMapRoute
      ? <App projectSlug={project.slug} backTo={'/' + routeId} />
      : <ProjectLandingPage projectSlug={project.slug} basePath={'/' + routeId} project={project} />}</StrictMode>))
    .catch(() => window.location.replace('/plot_lists'));
} else {
  window.location.replace('/plot_lists');
}
