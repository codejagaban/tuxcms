import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/shadcn/select';

/**
 * A dropdown of plain choices, on shadcn's select. `options` is a list of
 * { value, label, disabled }; `onValueChange` gets the chosen value. The box
 * shows the chosen option's label. `id`, `aria-label` and `title` go on the
 * box itself, so a <label htmlFor> or a wrapping <label> names it.
 */
export default function SelectField({
  value,
  onValueChange,
  options,
  disabled,
  name,
  size,
  className,
  ...trigger
}) {
  return (
    <Select items={options} value={value} onValueChange={onValueChange} disabled={disabled} name={name}>
      <SelectTrigger size={size} className={className} {...trigger}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
