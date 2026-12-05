const {printf:sprintf} = require('fast-printf');
const { DataError } = require('@themost/common');
const {QueryField} = require('@themost/query');
/**
 * @param {import('./types').DataEventArgs} event
 * @param {Function} callback
 */
function beforeExecute(event, callback) {
    try {
        if (event.emitter) {
            const { model } = event.emitter;
            if (model == null) {
                return callback(new DataError('E_MODEL', 'A before execute event was raised without a model.', null, null));
            }
            // get expand expressions defined by the emitter, typically this is a DataQueryable instance
            const {$expand: expands} = event.emitter;
            if (expands && Array.isArray(expands)) {
                // get attributes from the expand expressions, if the expression is a string then use it as attribute name, otherwise use the name property of the object
                /**
                 * @type {Array<import('./types').DataField>}
                 */
                const attributes = expands.filter((x) => {
                    return typeof x === 'string' || (typeof x === 'object' && x != null && Object.prototype.hasOwnProperty.call(x,'name'));
                }).map((x) => {
                    return typeof x === 'string' ? x : x.name;
                }).map((x) => {
                    return model.getAttribute(x);
                });
                for (const attribute of attributes) {
                    if (attribute == null) {
                        return callback(new DataError('E_ATTRIBUTE', sprintf('Data attribute "%s" cannot be found.', attribute), null, model.name));
                    }
                    // check if attribute is a @json.expandable attribute, if so then skip the validation
                    if (attribute.type === 'Json') {
                        continue;
                    }
                    const jsonExpandable = Object.getOwnPropertyDescriptor(attribute, '@json.expandable');
                    if (jsonExpandable && jsonExpandable.value === true) {
                        continue;
                    }
                    // validate if the attribute is a valid association mapping
                    const mapping = model.inferMapping(attribute.name);
                    if (mapping == null) {
                        // if the mapping is not found then throw an error
                        return callback(new DataError('E_ASSOCIATION', sprintf('Data association mapping "%s" cannot be found.', attribute), null, model.name));
                    }
                    if (attribute.many === true) {
                        // do nothing if the attribute is a collection
                        continue;
                    }
                    // try to validate if current expand attribute is a part of the selected fields.
                    if (mapping.associationType === 'association' && mapping.childModel === model.name) {
                        // create dummy query
                        const { $select: select } = model.asQueryable().select(attribute.name).query;
                        // get first field
                        const selectList = select && select[model.viewAdapter] ? select[model.viewAdapter] : [];
                        const [selectField] = selectList;
                        // search for this field in the current query
                        const { $select: currentSelect } = event.emitter.query;
                        const currentSelectList = currentSelect && currentSelect[model.viewAdapter] ? currentSelect[model.viewAdapter] : [];
                        if (currentSelectList.find(f => f instanceof QueryField && f.getName() === selectField.getName()) == null) {
                            currentSelectList.push(selectField);
                        }
                    }
                }
            }
        }
        return callback();
    } catch (err) {
        return callback(err);
    }
}
/**
 * @param {import('./types').DataEventArgs} event
 * @param {Function} callback
 */
function afterExecute(event, callback) {
    return callback();
}

module.exports = {
    beforeExecute,
    afterExecute
};