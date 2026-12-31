import { Component } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';

/**
 * Prevents a single screen error from unmounting the entire React tree and
 * leaving browser Back navigation stuck on a blank page.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  componentDidCatch(error, info) {
    console.error('[GameRIN] Route render error:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="empty" style={{ paddingTop: 80 }}>
        <div className="empty-icon-wrap"><Icon name="alert" size={26} /></div>
        <h3 style={{ fontSize: 22 }}>Something went wrong on this page</h3>
        <p className="text-sm dim mt-8">{this.state.message}</p>
        <div className="mt-16 row gap-8" style={{ justifyContent: 'center' }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              window.history.back();
            }}
          >
            Go back
          </button>
          <Link
            to="/"
            className="btn btn-primary"
            onClick={() => this.setState({ hasError: false, message: '' })}
          >
            Back to home
          </Link>
        </div>
      </div>
    );
  }
}

