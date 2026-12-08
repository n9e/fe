In the Table NG panel editor, open **Transform**, click **Add transformation**, and select **Filter fields by name**. This step chooses which columns pass to the next step. It preserves column order, row order, and cell values.

## Select fields

- **Include** (default) keeps only the selected columns. Use it when the table should always show a fixed set of columns.
- **Exclude** removes the selected columns and keeps all others, including columns that appear in future query results.

Under **Fields**, select a column or type its full name and press Enter. You can enter a name before it appears in the query results. Clearing the list passes all input columns through in either mode.

Names must match the display name at this step exactly, including case. Characters such as `.` and `*` match literally. If an earlier step renamed `host` to `Server`, select `Server` here. Each result table is filtered separately. A table with no remaining columns drops out of the results.

## Example

A query returns two log entries for the same host.

| host   | status | scrape_region |
| ------ | ------ | ------------- |
| web-01 | 200    | east          |
| web-01 | 500    | east          |

Select **Include** and choose `host` and `status`. Both entries remain.

| host   | status |
| ------ | ------ |
| web-01 | 200    |
| web-01 | 500    |

If the query later adds a `zone` column, the table still shows only `host` and `status`. To show new columns such as `zone`, select **Exclude** and enter only `scrape_region`.

If the next step is **Organize fields by name**, its field list shows only the columns that pass the current filter. Switching back restores the names and order you set for those columns.

## Panel JSON

The example corresponds to one entry in the panel's `transformationsNG` array.

```json
{
  "id": "filterFieldsByName",
  "options": {
    "include": { "names": ["host", "status"] }
  }
}
```

For **Exclude**, set `options` to `{ "exclude": { "names": ["scrape_region"] } }`.
