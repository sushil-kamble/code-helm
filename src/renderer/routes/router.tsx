import { createHashRouter } from 'react-router-dom';
import App from '@/App';
import Chat from '@/routes/Chat';

export const router = createHashRouter([
  {
    path: '/',
    element: <App />,
    children: [
      {
        index: true,
        element: <Chat />,
      },
    ],
  },
]);
