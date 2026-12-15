import { experimental_useSearch as useSearch } from "fumadocs-core/search/client";
import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
  type SharedProps,
} from "fumadocs-ui/components/dialog/search";
import type { ReactElement } from "react";

import { trackEvent } from "@/lib/analytics";
import { searchDocs } from "@/lib/docsSearch";

export default function DocsSearchDialog(props: SharedProps): ReactElement {
  const search = useSearch(searchDocs);

  return (
    <SearchDialog
      {...search}
      {...props}
      onSelect={() => {
        trackEvent("docs_search_select", { has_query: search.search.trim().length > 0 });
      }}
    >
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList />
      </SearchDialogContent>
    </SearchDialog>
  );
}
