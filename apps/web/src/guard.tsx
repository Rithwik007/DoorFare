import { Component } from 'react';
import type { ReactNode } from 'react';

// One broken part must not leave a blank page (decision 0042). `name` says which part; `reset` changes
// when the traveller moves on, which clears the error.
export class Guard extends Component<{name:string;reset?:string;children:ReactNode},{failed:boolean}> {
  override state = {failed:false};
  static getDerivedStateFromError() { return {failed:true}; }
  override componentDidUpdate(before:{reset?:string}) { if (this.state.failed && before.reset !== this.props.reset) this.setState({failed:false}); }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="card p-6 text-center">
        <p className="text-[15px] font-semibold">{this.props.name} ran into a problem</p>
        <p className="mx-auto mt-1 max-w-sm text-[13px] text-mute">Nothing you saved is lost. Try this part again, or reload to get the latest version of DoorFare.</p>
        <div className="mt-4 flex justify-center gap-2">
          <button type="button" className="btn btn-secondary" onClick={() => this.setState({failed:false})}>Try again</button>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}
