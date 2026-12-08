import React from 'react';
import { cn } from '../lib/utils';
import { useI18n } from '../hooks/use-i18n';
import { Table, TableBody, TableCell, TableRow } from './ui/table';

interface PropertyDefinitionProps {
  initialValue: React.ReactNode;
  appliesTo: React.ReactNode;
  inherited: 'yes' | 'no';
  animatable: 'yes' | 'no' | 'see-notes';
  percentages?: React.ReactNode;
  className?: string;
}

const PropertyDefinition = ({
  initialValue,
  appliesTo,
  inherited,
  animatable,
  percentages,
  className,
}: PropertyDefinitionProps) => {
  const text = useI18n();

  const data = [
    {
      key: 'initial-value',
      property: text('css-api.property.initial_value'),
      value: initialValue,
    },
    {
      key: 'applies-to',
      property: text('css-api.property.applies_to'),
      value: appliesTo,
    },
    {
      key: 'inherited',
      property: text('css-api.property.inherited'),
      value: text(`css-api.property.value_${inherited}`),
    },
    {
      key: 'animatable',
      property: text('css-api.property.animatable'),
      value: text(`css-api.property.value_${animatable}`),
    },
  ];

  if (percentages) {
    data.push({
      key: 'percentages',
      property: text('css-api.property.percentages'),
      value: percentages,
    });
  }

  return (
    <div className={cn('not-prose', className)}>
      <Table>
        <TableBody>
          {data.map((row) => (
            <TableRow key={row.key}>
              <TableCell className="w-[120px] font-medium text-muted-foreground">
                {row.property}
              </TableCell>
              <TableCell>{row.value}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

export { PropertyDefinition };
export type { PropertyDefinitionProps };
