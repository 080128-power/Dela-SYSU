import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { CompanionView, connectCompanion } from '../../modules/companion/view';
import './styles/companion.css';

const scheme = window.matchMedia('(prefers-color-scheme: dark)');
const syncTheme = () => document.documentElement.classList.toggle('dark', scheme.matches);
scheme.addEventListener('change', syncTheme);
syncTheme();
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});
connectCompanion(queryClient);

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <CompanionView client={queryClient} />
  </QueryClientProvider>,
);
