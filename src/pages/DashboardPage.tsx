import { useCallback } from 'react';
import {
  Alert,
  Box,
  Card,
  CardContent,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import Grid from '@mui/material/Grid2';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client';
import type { Dashboard } from '../api/types';
import { formatDateTime, formatDay } from '../format';
import { usePolling } from '../hooks/usePolling';
import { cellColors } from '../theme';

function Stat({ label, value, testId, hint }: { label: string; value: string | number; testId: string; hint?: string }) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
        <Typography variant="h4" component="p" data-testid={testId}>
          {value}
        </Typography>
        {hint && (
          <Typography variant="caption" color="text.secondary">
            {hint}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const fetchDashboard = useCallback((signal: AbortSignal) => api<Dashboard>('/api/dashboard/', { signal }), []);
  const { data, error } = usePolling(fetchDashboard, 5000);

  if (!data) {
    return (
      <Stack spacing={2}>
        <Typography variant="h5" component="h1">
          Auditor dashboard
        </Typography>
        {error ? <Alert severity="error">{error.message}</Alert> : <Skeleton variant="rounded" height={360} />}
      </Stack>
    );
  }

  const { current } = data;
  const chartData = data.history.map((p, i) => ({
    ...p,
    label: i === data.history.length - 1 ? `${formatDay(p.date)} (now)` : formatDay(p.date),
  }));

  return (
    <Stack spacing={2}>
      <Typography variant="h5" component="h1">
        Auditor dashboard
      </Typography>
      {error && <Alert severity="warning">Refresh failed: {error.message}. Showing last known data.</Alert>}

      <Grid container spacing={2}>
        <Grid size={{ xs: 6, md: 3 }}>
          <Stat label="Occupied locations" value={current.occupied} testId="stat-occupied" hint={`of ${current.capacity}`} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <Stat label="Free locations" value={current.free} testId="stat-free" />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <Stat label="Utilization" value={`${current.utilization_percent}%`} testId="stat-utilization" />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <Stat
            label="Units in stock"
            value={current.total_units.toLocaleString()}
            testId="stat-units"
            hint={`Today: ${current.loads_today} loads, ${current.unloads_today} unloads`}
          />
        </Grid>
      </Grid>

      <Card>
        <CardContent>
          <Typography variant="h6" component="h2">
            Occupancy over the past 7 days
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }} data-testid="history-definition">
            {data.history_definition}
          </Typography>
          <Box sx={{ width: '100%', height: 280 }} aria-hidden>
            <ResponsiveContainer>
              <BarChart data={chartData} margin={{ left: -20, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={50} />
                <YAxis domain={[0, current.capacity]} allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="occupied" name="Occupied" stackId="a" fill={cellColors.occupied} />
                <Bar dataKey="free" name="Free" stackId="a" fill={cellColors.free} />
              </BarChart>
            </ResponsiveContainer>
          </Box>
          <TableContainer>
            <Table size="small" aria-label="Daily occupancy" data-testid="history-table">
              <TableHead>
                <TableRow>
                  <TableCell>Day (UTC)</TableCell>
                  <TableCell align="right">Occupied</TableCell>
                  <TableCell align="right">Free</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {chartData.map((p) => (
                  <TableRow key={p.date} data-testid="history-row">
                    <TableCell>{p.label}</TableCell>
                    <TableCell align="right">{p.occupied}</TableCell>
                    <TableCell align="right">{p.free}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="h6" component="h2" gutterBottom>
                Stock by item (top 5)
              </Typography>
              <Table size="small" aria-label="Stock by item">
                <TableHead>
                  <TableRow>
                    <TableCell>Item</TableCell>
                    <TableCell align="right">Pallets</TableCell>
                    <TableCell align="right">Units</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.top_items.map((i) => (
                    <TableRow key={i.item_name}>
                      <TableCell>{i.item_name}</TableCell>
                      <TableCell align="right">{i.pallets}</TableCell>
                      <TableCell align="right">{i.units}</TableCell>
                    </TableRow>
                  ))}
                  {data.top_items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={3}>The warehouse is empty.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="h6" component="h2" gutterBottom>
                Longest-stored pallets
              </Typography>
              <Table size="small" aria-label="Longest-stored pallets">
                <TableHead>
                  <TableRow>
                    <TableCell>Pallet</TableCell>
                    <TableCell>Location</TableCell>
                    <TableCell>Loaded</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.oldest_pallets.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        {p.pallet_number}
                        <Typography variant="caption" display="block" color="text.secondary">
                          {p.item_name}
                        </Typography>
                      </TableCell>
                      <TableCell>{p.location}</TableCell>
                      <TableCell>{formatDateTime(p.loaded_at)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card>
        <CardContent>
          <Typography variant="h6" component="h2" gutterBottom>
            Recent movements
          </Typography>
          <TableContainer>
            <Table size="small" aria-label="Recent movements" data-testid="recent-movements">
              <TableHead>
                <TableRow>
                  <TableCell>When</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell>Pallet</TableCell>
                  <TableCell>Location</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>By</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.recent_movements.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{formatDateTime(m.created_at)}</TableCell>
                    <TableCell>{m.kind === 'load' ? 'Load' : 'Unload'}</TableCell>
                    <TableCell>{m.pallet_number}</TableCell>
                    <TableCell>{m.kind === 'load' ? `A1 → ${m.location_code}` : `${m.location_code} → A1`}</TableCell>
                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{m.performed_by_username}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Stack>
  );
}
