import { useState } from 'react';
import {
  AppBar,
  Box,
  Button,
  Chip,
  Container,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import WarehouseIcon from '@mui/icons-material/Warehouse';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { can, ROLE_LABELS, useAuth } from '../auth/AuthContext';

export default function Layout() {
  const { user, logout: endSession } = useAuth();
  const navigate = useNavigate();
  const logout = () => endSession().then(() => navigate('/login', { replace: true }));
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down('md'));
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const perms = can(user?.role);

  const links = [
    { to: '/', label: 'Warehouse map' },
    { to: '/pallets', label: 'Pallets' },
    { to: '/shuttle', label: 'Shuttle' },
    ...(perms.viewDashboard ? [{ to: '/dashboard', label: 'Dashboard' }] : []),
    ...(perms.manageUsers ? [{ to: '/users', label: 'Users' }] : []),
  ];
  const isActive = (to: string) => (to === '/' ? location.pathname === '/' : location.pathname.startsWith(to));
  const roleLabel = user?.role ? ROLE_LABELS[user.role] : '';

  return (
    <Box sx={{ minHeight: '100vh' }}>
      <AppBar position="sticky">
        <Toolbar sx={{ gap: 1 }}>
          {compact && (
            <IconButton color="inherit" edge="start" aria-label="Open navigation" onClick={() => setOpen(true)}>
              <MenuIcon />
            </IconButton>
          )}
          <WarehouseIcon aria-hidden />
          <Typography variant="h6" component="div" sx={{ mr: 2, whiteSpace: 'nowrap' }}>
            WMS
          </Typography>
          {!compact && (
            <Box component="nav" aria-label="Main" sx={{ display: 'flex', gap: 0.5, flexGrow: 1 }}>
              {links.map((l) => (
                <Button
                  key={l.to}
                  component={NavLink}
                  to={l.to}
                  end={l.to === '/'}
                  color="inherit"
                  sx={{ opacity: isActive(l.to) ? 1 : 0.75, borderBottom: isActive(l.to) ? '2px solid #fff' : '2px solid transparent', borderRadius: 0 }}
                >
                  {l.label}
                </Button>
              ))}
            </Box>
          )}
          {compact && <Box sx={{ flexGrow: 1 }} />}
          <Chip
            data-testid="current-user"
            label={compact ? roleLabel : `${user?.username} · ${roleLabel}`}
            size="small"
            sx={{ bgcolor: 'rgba(255,255,255,0.15)', color: '#fff' }}
          />
          {!compact && (
            <Button color="inherit" onClick={logout}>
              Log out
            </Button>
          )}
        </Toolbar>
      </AppBar>

      <Drawer open={compact && open} onClose={() => setOpen(false)}>
        <Box sx={{ width: 260 }} role="presentation">
          <Box sx={{ p: 2 }}>
            <Typography fontWeight={600}>{user?.username}</Typography>
            <Typography variant="body2" color="text.secondary">
              {roleLabel}
            </Typography>
          </Box>
          <Divider />
          <List component="nav" aria-label="Main">
            {links.map((l) => (
              <ListItemButton
                key={l.to}
                component={NavLink}
                to={l.to}
                selected={isActive(l.to)}
                onClick={() => setOpen(false)}
              >
                <ListItemText primary={l.label} />
              </ListItemButton>
            ))}
            <Divider />
            <ListItemButton onClick={logout}>
              <ListItemText primary="Log out" />
            </ListItemButton>
          </List>
        </Box>
      </Drawer>

      <Container component="main" maxWidth="lg" sx={{ py: { xs: 2, md: 3 }, px: { xs: 2, md: 3 } }}>
        <Outlet />
      </Container>
    </Box>
  );
}
