import {Component, type ReactNode} from 'react'

export class ChatBoundary extends Component<{children:ReactNode}, {failed:boolean}> {
  state = {failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    return this.state.failed
      ? <div className="portalGuide" role="alert"><section>The assistant could not display this conversation. <button type="button" onClick={()=>this.setState({failed:false})}>Restart chat</button></section></div>
      : this.props.children
  }
}
