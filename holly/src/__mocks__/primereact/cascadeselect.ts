import React from "react";

export const CascadeSelect = ({ value, onChange, options }: any) => {
  const createOptions = (items: any[]): React.ReactNode[] =>
    items.flatMap((item) =>
      item.zones
        ? createOptions(item.zones)
        : item.code
          ? [
              React.createElement(
                "option",
                { key: item.code, value: item.code },
                item.city,
              ),
            ]
          : [],
    );

  return React.createElement("select", {
    value,
    onChange: (event: React.ChangeEvent<HTMLSelectElement>) =>
      onChange({ value: event.currentTarget.value }),
    "data-testid": "timezone-cascade-select",
  },
  options.flatMap((group: any) => createOptions(group.zones || [])));
};
