import { Login } from './_impl/auth/Auth';

/** Sign in for owner, manager and admin (email + password) */
export default function AdminLogin() { return <Login kind="admin" />; }
