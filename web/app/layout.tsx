import type { Metadata, Viewport } from 'next';
import './globals.css';
export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#11776d"};
export const metadata:Metadata={title:'ClinicFlow — Smart queue management',description:'Easy QR token booking and clinic queue management.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
