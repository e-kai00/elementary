import { ChangeDetectionStrategy, Component } from '@angular/core';

import { CHEMICAL_ELEMENTS } from '../../../learning/data/chemical-elements.data';

// Demonstration data only; backend discoveries will be connected in a later task.
const MOCK_DISCOVERED_ELEMENT_IDS: ReadonlySet<number> = new Set([1, 2, 6, 8, 10, 11, 12, 20]);

@Component({
  selector: 'app-periodic-table-page',
  standalone: true,
  templateUrl: './periodic-table-page.html',
  styleUrl: './periodic-table-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PeriodicTablePageComponent {
  protected readonly elements = CHEMICAL_ELEMENTS;
  protected readonly discoveredElementIds = MOCK_DISCOVERED_ELEMENT_IDS;
  protected readonly discoveredCount = this.elements.filter((element) =>
    this.discoveredElementIds.has(element.atomicNumber),
  ).length;
}
