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
 * { value, label, disabled, dot }; `onValueChange` gets the chosen value. An
 * option with a dot (a background colour class) shows a small solid dot in
 * that colour before its label, in the list and in the box once chosen. `id`, `aria-label` and `title` go on the
 * box itself, so a <label htmlFor> or a wrapping <label> names it.
 */
const OptionLabel = ({ option }) => (
  <span className="flex min-w-0 items-center gap-1.5">
    {option.dot && <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${option.dot}`} />}
    <span className="truncate">{option.label}</span>
  </span>
);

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
        <SelectValue>
          {(chosen) => {
            const option = options.find((item) => item.value === chosen);
            return option ? <OptionLabel option={option} /> : null;
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
              <OptionLabel option={option} />
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
