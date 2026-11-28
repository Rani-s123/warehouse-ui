import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import type { Location } from '../api/types';
import { cellColors } from '../theme';

const COLUMNS = ['A', 'B', 'C', 'D', 'E'];
const ROWS = [1, 2, 3, 4, 5];

export function cellState(loc: Location): 'transfer' | 'occupied' | 'free' {
  if (loc.is_transfer) return 'transfer';
  return loc.pallet ? 'occupied' : 'free';
}

const STATE_TEXT = { transfer: 'Transfer point', occupied: 'Occupied', free: 'Free' };

export function Legend() {
  const items = [
    { color: cellColors.free, label: 'Free storage location', mark: 'Free' },
    { color: cellColors.occupied, label: 'Occupied storage location', mark: 'Occupied' },
    { color: cellColors.transfer, label: 'A1 transfer point (pallets enter/leave)', mark: 'Transfer' },
  ];
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={{ xs: 0.75, sm: 2 }}
      component="ul"
      aria-label="Map legend"
      sx={{ listStyle: 'none', p: 0, m: 0 }}
      data-testid="map-legend"
    >
      {items.map((i) => (
        <Stack key={i.label} component="li" direction="row" spacing={1} alignItems="center">
          <Box
            sx={{
              bgcolor: i.color,
              color: '#fff',
              fontSize: 11,
              fontWeight: 600,
              px: 0.75,
              py: 0.25,
              borderRadius: 1,
              minWidth: 64,
              textAlign: 'center',
            }}
          >
            {i.mark}
          </Box>
          <Typography variant="body2">{i.label}</Typography>
        </Stack>
      ))}
    </Stack>
  );
}

interface Props {
  locations: Location[];
  selected: string | null;
  onSelect: (code: string) => void;
}

export default function WarehouseGrid({ locations, selected, onSelect }: Props) {
  const byCode = new Map(locations.map((l) => [l.code, l]));
  const headerSx = { textAlign: 'center', fontWeight: 600, color: 'text.secondary', fontSize: 13 } as const;

  return (
    <Box
      role="group"
      aria-label="Warehouse floor, columns A to E, rows 1 to 5"
      data-testid="warehouse-grid"
      sx={{
        display: 'grid',
        gridTemplateColumns: '20px repeat(5, minmax(0, 1fr))',
        gap: { xs: 0.5, sm: 1 },
      }}
    >
      <Box />
      {COLUMNS.map((c) => (
        <Box key={c} sx={headerSx} aria-hidden>
          {c}
        </Box>
      ))}
      {ROWS.map((r) => (
        <Box key={r} sx={{ display: 'contents' }}>
          <Box sx={{ ...headerSx, alignSelf: 'center' }} aria-hidden>
            {r}
          </Box>
          {COLUMNS.map((c) => {
            const code = `${c}${r}`;
            const loc = byCode.get(code);
            if (!loc) return <Box key={code} />;
            const state = cellState(loc);
            const isSelected = selected === code;
            const label =
              state === 'occupied'
                ? `${code}, occupied, pallet ${loc.pallet!.pallet_number}, ${loc.pallet!.item_name}`
                : state === 'free'
                  ? `${code}, free storage location`
                  : `${code}, transfer point`;
            return (
              <ButtonBase
                key={code}
                aria-label={label}
                aria-pressed={isSelected}
                data-testid={`cell-${code}`}
                data-state={state}
                onClick={() => onSelect(code)}
                sx={{
                  bgcolor: cellColors[state],
                  color: '#fff',
                  borderRadius: 1.5,
                  minHeight: { xs: 64, sm: 88 },
                  p: { xs: 0.5, sm: 1 },
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  textAlign: 'left',
                  overflow: 'hidden',
                  outline: isSelected ? '4px solid #ffb300' : 'none',
                  outlineOffset: 2,
                  backgroundImage:
                    state === 'transfer'
                      ? 'repeating-linear-gradient(45deg, rgba(255,255,255,0.12) 0 6px, transparent 6px 12px)'
                      : 'none',
                  '&:focus-visible': { outline: '4px solid #ffb300' },
                  transition: 'transform .1s',
                  '&:hover': { transform: 'scale(1.02)' },
                }}
              >
                <Typography component="span" sx={{ fontWeight: 700, fontSize: { xs: 15, sm: 18 }, lineHeight: 1.1 }}>
                  {code}
                </Typography>
                <Typography
                  component="span"
                  data-testid={`cell-${code}-status`}
                  sx={{
                    fontSize: { xs: 10, sm: 12 },
                    fontWeight: 600,
                    // Upper case does not fit a ~47px phone cell; sentence case does.
                    textTransform: { xs: 'none', sm: 'uppercase' },
                    letterSpacing: { xs: 0, sm: 0.3 },
                    whiteSpace: 'nowrap',
                  }}
                >
                  {state === 'transfer' ? (
                    <>
                      <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                        Transfer point
                      </Box>
                      <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>
                        Transfer
                      </Box>
                    </>
                  ) : (
                    STATE_TEXT[state]
                  )}
                </Typography>
                {state === 'occupied' && (
                  <Typography
                    component="span"
                    sx={{
                      fontSize: 11,
                      opacity: 0.95,
                      width: '100%',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      display: { xs: 'none', sm: 'block' },
                    }}
                  >
                    {loc.pallet!.pallet_number}
                  </Typography>
                )}
              </ButtonBase>
            );
          })}
        </Box>
      ))}
    </Box>
  );
}
