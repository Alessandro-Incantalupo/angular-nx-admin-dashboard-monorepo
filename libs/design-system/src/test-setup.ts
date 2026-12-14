// Runs before each test file; Angular's unit-test builder has already set up TestBed (zoneless).
import { getTestBed } from '@angular/core/testing';

getTestBed().configureTestingModule({
  errorOnUnknownElements: true,
  errorOnUnknownProperties: true,
});
