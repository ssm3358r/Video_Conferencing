export const getGalleryLayout = (count, width, height) => {
    if (count < 1) return { columns: 1, rows: 1, gridColumns: 1 };

    const preferredColumns = count <= 1 ? 1
        : count <= 4 ? 2
        : count <= 7 ? 3
        : count === 9 ? 3
        : count <= 12 ? 4
        : Math.ceil(Math.sqrt(count * (width / Math.max(height, 1)) / (16 / 9)));
    const responsiveColumns = width < 640 ? 1 : width < 980 ? Math.min(preferredColumns, 2) : preferredColumns;
    const columns = Math.min(count, responsiveColumns);
    const rows = Math.ceil(count / columns);
    const remainder = count % columns || columns;
    const gcd = (a, b) => b === 0 ? a : gcd(b, a % b);
    const gridColumns = columns * remainder / gcd(columns, remainder);
    return { columns, rows, remainder, gridColumns };
};
