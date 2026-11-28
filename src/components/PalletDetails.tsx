import { Box, Typography } from '@mui/material';
import type { Pallet } from '../api/types';
import { formatDateTime } from '../format';

export default function PalletDetails({ pallet }: { pallet: Pallet }) {
  const rows: [string, string, string][] = [
    ['Pallet number', pallet.pallet_number, 'pallet-number'],
    ['Barcode', pallet.barcode, 'barcode'],
    ['Item', pallet.item_name, 'item'],
    ['Quantity', pallet.quantity.toLocaleString(), 'quantity'],
    ['Location', pallet.location, 'location'],
    ['Loaded', formatDateTime(pallet.loaded_at), 'loaded-at'],
    ['Loaded by', pallet.loaded_by ?? '—', 'loaded-by'],
  ];
  return (
    <Box
      component="dl"
      data-testid="pallet-details"
      sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 2, rowGap: 0.75, m: 0 }}
    >
      {rows.map(([label, value, id]) => (
        <Box key={id} sx={{ display: 'contents' }}>
          <Typography component="dt" variant="body2" color="text.secondary">
            {label}
          </Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 500, wordBreak: 'break-word' }} data-testid={`detail-${id}`}>
            {value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
