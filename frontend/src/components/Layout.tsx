/**
 * Layout — Application Shell component.
 * Re-exports the AppShell composing AppSidebar, AppNavbar, and MainContent.
 */
import { AppShell } from "./shell/AppShell";

export { AppShell };
export const Layout = AppShell;
export default AppShell;
