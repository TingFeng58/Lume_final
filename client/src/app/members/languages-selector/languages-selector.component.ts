import { Component, EventEmitter, Input, Output, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LANGUAGES } from '../../_constants/profile-options';

@Component({
    selector: 'app-languages-selector',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './languages-selector.component.html',
    styleUrl: './languages-selector.component.scss'
})
export class LanguagesSelectorComponent implements OnInit {
    @Input() selectedLanguages: string[] = [];
    @Output() languagesChange = new EventEmitter<string[]>();
    @Output() close = new EventEmitter<void>();

    languages = [...LANGUAGES].sort();
    filteredLanguages: string[] = [];
    tempSelected: string[] = [];
    searchQuery = '';

    ngOnInit() {
        this.tempSelected = [...this.selectedLanguages];
        this.filteredLanguages = [...this.languages];
    }

    filterLanguages() {
        const query = this.searchQuery.toLowerCase().trim();
        if (!query) {
            this.filteredLanguages = [...this.languages];
        } else {
            this.filteredLanguages = this.languages.filter(lang =>
                lang.toLowerCase().includes(query)
            );
        }
    }

    toggleLanguage(language: string) {
        const index = this.tempSelected.indexOf(language);
        if (index > -1) {
            this.tempSelected.splice(index, 1);
        } else {
            this.tempSelected.push(language);
        }
    }

    isSelected(language: string): boolean {
        return this.tempSelected.includes(language);
    }

    removeLanguage(language: string) {
        const index = this.tempSelected.indexOf(language);
        if (index > -1) {
            this.tempSelected.splice(index, 1);
        }
    }

    save() {
        this.languagesChange.emit([...this.tempSelected]);
        this.close.emit();
    }

    cancel() {
        this.close.emit();
    }
}
