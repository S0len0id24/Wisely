// AI-assisted implementation using OpenAI Codex.
// Filters available categories based on transaction type.

// Category values come from MongoDB; the server also verifies name and type.
(() => {
    const type = document.getElementById("type");
    const category = document.getElementById("category");
    function filterCategories() {
        for (const option of category.options) {
            const available = !option.value || option.dataset.type === type.value;
            option.hidden = !available;
            option.disabled = !available;
        }
        if (category.selectedOptions[0]?.disabled) category.value = "";
    }
    type.addEventListener("change", filterCategories);
    filterCategories();
})();
