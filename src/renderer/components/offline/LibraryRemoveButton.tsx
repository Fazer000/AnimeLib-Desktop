/** Кнопка удаления в библиотеке загрузок. */
import React from 'react';
import { IconButton, Tooltip, useTheme } from '@mui/material';
import { OFFLINE_ICON } from '../../../constants';
import { Trash2 } from '../icons';

interface LibraryRemoveButtonProps {
  label: string;
  onClick: React.MouseEventHandler<HTMLButtonElement>;
}

/** Показывает кнопку удаления и подсказку о её действии. */
function LibraryRemoveButton({ label, onClick }: LibraryRemoveButtonProps) {
  const { customColors } = useTheme().palette;
  return (
    <Tooltip title={label} arrow>
      <IconButton
        aria-label={label}
        onClick={onClick}
        sx={{
          flexShrink: 0,
          width: 36,
          height: 36,
          borderRadius: 1.5,
          color: customColors.accentTextColor,
          backgroundColor: customColors.mutedColor,
          transition: 'background-color 0.15s, color 0.15s',
          '&:hover': {
            color: customColors.dangerColor,
            backgroundColor: `rgba(${customColors.dangerRgb}, 0.14)`,
          },
        }}
      >
        <Trash2 sx={{ fontSize: OFFLINE_ICON.lg }} />
      </IconButton>
    </Tooltip>
  );
}

export default LibraryRemoveButton;
