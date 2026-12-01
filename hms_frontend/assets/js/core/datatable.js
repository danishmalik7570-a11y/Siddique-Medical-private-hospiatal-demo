/**
 * Reusable DataTable component with search, column sorting, pagination,
 * loading skeletons, and empty state rendering.
 */

import { escapeHTML, debounce } from "./utils.js";

export class DataTable {
  constructor(container, { columns, fetchData, pageSize = 20, emptyText = "No records found." }) {
    this.container = typeof container === "string" ? document.querySelector(container) : container;
    this.columns = columns;
    this.fetchData = fetchData;
    this.pageSize = pageSize;
    this.emptyText = emptyText;
    this.state = {
      page: 1,
      search: "",
      ordering: "",
    };
    this._init();
  }

  _init() {
    this.container.innerHTML = `
      <div class="flex items-center justify-between gap-3 mb-4">
        <input type="search" class="form-control" style="max-width: 280px;" placeholder="Search..." data-dt-search />
        <div class="text-sm text-muted" data-dt-meta></div>
      </div>
      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              ${this.columns
                .map(
                  (col) => `
                <th ${col.sortable ? `data-sort="${escapeHTML(col.key)}" style="cursor:pointer;"` : ""}>
                  ${escapeHTML(col.label)}
                </th>`
                )
                .join("")}
            </tr>
          </thead>
          <tbody data-dt-body></tbody>
        </table>
      </div>
      <div class="flex items-center justify-between mt-4" data-dt-pager></div>
    `;

    const searchInput = this.container.querySelector("[data-dt-search]");
    searchInput.addEventListener(
      "input",
      debounce((e) => {
        this.state.search = e.target.value.trim();
        this.state.page = 1;
        this.reload();
      }, 300)
    );

    this.container.querySelectorAll("th[data-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        const key = th.getAttribute("data-sort");
        this.state.ordering = this.state.ordering === key ? `-${key}` : key;
        this.reload();
      });
    });

    this.reload();
  }

  _renderSkeleton() {
    const tbody = this.container.querySelector("[data-dt-body]");
    tbody.innerHTML = Array.from({ length: 4 })
      .map(
        () => `
      <tr>
        ${this.columns
          .map(() => `<td><div class="skeleton" style="height: 16px; width: 80%;"></div></td>`)
          .join("")}
      </tr>`
      )
      .join("");
  }

  async reload() {
    this._renderSkeleton();
    const tbody = this.container.querySelector("[data-dt-body]");
    const metaEl = this.container.querySelector("[data-dt-meta]");
    const pagerEl = this.container.querySelector("[data-dt-pager]");

    try {
      const result = await this.fetchData({
        page: this.state.page,
        page_size: this.pageSize,
        search: this.state.search,
        ordering: this.state.ordering,
      });

      const items = result?.items || result || [];
      const pagination = result?.pagination || {
        count: items.length,
        page: 1,
        total_pages: 1,
      };

      if (!items.length) {
        tbody.innerHTML = `
          <tr>
            <td colspan="${this.columns.length}">
              <div class="empty-state">${escapeHTML(this.emptyText)}</div>
            </td>
          </tr>
        `;
      } else {
        tbody.innerHTML = items
          .map(
            (row) => `
          <tr>
            ${this.columns
              .map((col) => {
                const content = col.render ? col.render(row) : escapeHTML(row[col.key] ?? "—");
                return `<td>${content}</td>`;
              })
              .join("")}
          </tr>`
          )
          .join("");
      }

      metaEl.textContent = `${pagination.count} record(s)`;
      pagerEl.innerHTML = `
        <span class="text-xs text-muted">Page ${pagination.page} of ${Math.max(1, pagination.total_pages)}</span>
        <div class="flex gap-2">
          <button type="button" class="btn btn-secondary btn-sm" data-dt-prev ${pagination.page <= 1 ? "disabled" : ""}>Previous</button>
          <button type="button" class="btn btn-secondary btn-sm" data-dt-next ${pagination.page >= pagination.total_pages ? "disabled" : ""}>Next</button>
        </div>
      `;

      pagerEl.querySelector("[data-dt-prev]").addEventListener("click", () => {
        if (this.state.page > 1) {
          this.state.page -= 1;
          this.reload();
        }
      });
      pagerEl.querySelector("[data-dt-next]").addEventListener("click", () => {
        if (this.state.page < pagination.total_pages) {
          this.state.page += 1;
          this.reload();
        }
      });
    } catch (err) {
      tbody.innerHTML = `
        <tr>
          <td colspan="${this.columns.length}">
            <div class="alert alert-danger">${escapeHTML(err.message || "Failed to load data.")}</div>
          </td>
        </tr>
      `;
    }
  }
}

