import {Component,type ReactNode} from 'react'
import {AlertTriangle} from 'lucide-react'
import {db} from './db'
type S={err:Error|null}
export class ErrorBoundary extends Component<{name:string;children:ReactNode},S>{
  state:S={err:null}
  static getDerivedStateFromError(err:Error):S{return {err}}
  componentDidCatch(e:Error){void db.audit.add({at:Date.now(),action:'crash:'+e.message.slice(0,120),entity:this.props.name}).catch(()=>{})}
  render(){
    if(!this.state.err) return this.props.children
    return (<div className="card m-4 p-6 max-w-md"><AlertTriangle size={22} strokeWidth={1.75} className="text-neg"/>
      <h2 className="mt-3 text-base font-semibold">Modul {this.props.name} gagal dimuat</h2>
      <p className="mt-1 text-sm text-mute">Data Anda tetap aman. Muat ulang modul ini; jika berulang, jalankan Cek Integritas Data di Pengaturan.</p>
      <button className="btn btn-primary mt-4" onClick={()=>this.setState({err:null})}>Muat ulang modul</button></div>)
  }
}
