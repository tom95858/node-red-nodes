
module.exports = function(RED) {
    "use strict";

    // Build a matcher function from one configured rule {t:"str"|"re", v:"..."}
    function buildMatcher(rule, ignoreCase) {
        var v = (rule.v === undefined || rule.v === null) ? "" : String(rule.v);
        if (rule.t === "re") {
            var re = new RegExp(v, ignoreCase ? "i" : "");
            return function(s) { return re.test(s); };
        }
        if (ignoreCase) {
            var lv = v.toLowerCase();
            return function(s) { return s.toLowerCase() === lv; };
        }
        return function(s) { return s === v; };
    }

    function isContainer(v) {
        return v !== null && typeof v === "object";
    }

    function childPath(parent, key, isArray) {
        if (isArray) { return parent + "[" + key + "]"; }
        if (parent === "") { return key; }
        return parent + "." + key;
    }

    function JsonFilterNode(n) {
        RED.nodes.createNode(this, n);
        var node = this;
        this.property = n.property || "payload";
        this.target = n.target || "key";        // key | path | value | any
        this.action = n.action || "keep";       // keep | remove
        this.ignoreCase = n.ignoreCase === true || n.ignoreCase === "true";
        this.dropEmpty = n.dropEmpty === true || n.dropEmpty === "true";
        this.rules = Array.isArray(n.rules) ? n.rules : [];

        var matchers = [];
        try {
            matchers = this.rules.filter(function(r) {
                return r && r.v !== undefined && r.v !== "";
            }).map(function(r) { return buildMatcher(r, node.ignoreCase); });
        } catch (e) {
            node.error("Invalid regular expression: " + e.message);
            node.status({fill:"red", shape:"ring", text:"invalid regex"});
            matchers = null;
        }

        function anyMatch(s) {
            for (var i = 0; i < matchers.length; i++) {
                if (matchers[i](s)) { return true; }
            }
            return false;
        }

        // Does this child (key + value at path) match the configured patterns?
        function childMatches(key, value, path, inArray) {
            var t = node.target;
            if ((t === "key" || t === "any") && !inArray && anyMatch(key)) { return true; }
            if ((t === "path" || t === "any") && anyMatch(path)) { return true; }
            if ((t === "value" || t === "any") && !isContainer(value) && anyMatch(String(value))) { return true; }
            return false;
        }

        // Return a new structure containing only matching parts, or undefined if nothing matched
        function keep(obj, path) {
            var isArr = Array.isArray(obj);
            var out = isArr ? [] : {};
            var found = false;
            Object.keys(obj).forEach(function(k) {
                var v = obj[k];
                var p = childPath(path, k, isArr);
                var r;
                if (childMatches(k, v, p, isArr)) {
                    r = RED.util.cloneMessage(v);
                } else if (isContainer(v)) {
                    r = keep(v, p);
                }
                if (r !== undefined) {
                    found = true;
                    if (isArr) { out.push(r); } else { out[k] = r; }
                }
            });
            return found ? out : undefined;
        }

        // Return a new structure with all matching parts removed
        function remove(obj, path) {
            var isArr = Array.isArray(obj);
            var out = isArr ? [] : {};
            Object.keys(obj).forEach(function(k) {
                var v = obj[k];
                var p = childPath(path, k, isArr);
                if (childMatches(k, v, p, isArr)) { return; }
                var r = isContainer(v) ? remove(v, p) : v;
                if (isArr) { out.push(r); } else { out[k] = r; }
            });
            return out;
        }

        this.on("input", function(msg, send, done) {
            if (matchers === null) {
                done("Invalid regular expression in node configuration");
                return;
            }
            var value = RED.util.getMessageProperty(msg, node.property);
            if (typeof value === "string") {
                try { value = JSON.parse(value); }
                catch (e) {
                    done("msg." + node.property + " is not valid JSON: " + e.message);
                    return;
                }
            }
            if (!isContainer(value)) {
                done("msg." + node.property + " is not a JSON object or array");
                return;
            }
            var result;
            if (node.action === "remove") {
                result = remove(value, "");
            } else {
                result = keep(value, "");
                if (result === undefined) { result = Array.isArray(value) ? [] : {}; }
            }
            if (node.dropEmpty && Object.keys(result).length === 0) {
                done();
                return;
            }
            RED.util.setMessageProperty(msg, node.property, result);
            send(msg);
            done();
        });
    }
    RED.nodes.registerType("jsonfilter", JsonFilterNode);
}
