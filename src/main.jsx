import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import store from './store';
import { attachStore } from './services';
import ErrorBoundary from './components/ErrorBoundary';
import AuthBootstrap from './components/AuthBootstrap';
import ToastContainer from './components/ToastContainer';
import TopProgressBar from './components/TopProgressBar';
import App from './App';
import './index.css';

// Connect Axios interceptors to Redux store cleanly without circular imports
attachStore(store);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <Provider store={store}>
        <BrowserRouter>
          <TopProgressBar />
          <AuthBootstrap>
            <App />
          </AuthBootstrap>
          <ToastContainer />
        </BrowserRouter>
      </Provider>
    </ErrorBoundary>
  </React.StrictMode>
);
