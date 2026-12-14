var should = require("should");
var helper = require("node-red-node-test-helper");
var testNode = require("../../../function/jsonfilter/jsonfilter.js");

describe("jsonfilter node", function() {
    "use strict";

    beforeEach(function(done) {
        helper.startServer(done);
    });

    afterEach(function(done) {
        helper.unload().then(function() {
            helper.stopServer(done);
        });
    });

    var sample = {id:7, name:"kitchen", temp_c:21, data:{temp_f:70, rh:40}, tags:["a", "b"]};

    function run(cfg, input, check, done) {
        var n = Object.assign({id:"n1", type:"jsonfilter", wires:[["n2"]]}, cfg);
        var flow = [n, {id:"n2", type:"helper"}];
        helper.load(testNode, flow, function() {
            var n1 = helper.getNode("n1");
            var n2 = helper.getNode("n2");
            n2.on("input", function(msg) {
                try { check(msg); done(); }
                catch (err) { done(err); }
            });
            n1.receive(input);
        });
    }

    it("should be loaded", function(done) {
        var flow = [{id:"n1", type:"jsonfilter", name:"jsonfilter"}];
        helper.load(testNode, flow, function() {
            helper.getNode("n1").should.have.property("name", "jsonfilter");
            done();
        });
    });

    it("keeps keys matching a string or regex at any depth", function(done) {
        run({target:"key", action:"keep", rules:[{t:"str", v:"id"}, {t:"re", v:"^temp"}]},
            {payload:sample}, function(msg) {
                msg.payload.should.eql({id:7, temp_c:21, data:{temp_f:70}});
            }, done);
    });

    it("does not modify the original object", function(done) {
        var input = JSON.parse(JSON.stringify(sample));
        run({target:"key", rules:[{t:"str", v:"id"}]}, {payload:input}, function(msg) {
            input.should.eql(sample);
        }, done);
    });

    it("removes keys matching a pattern", function(done) {
        run({target:"key", action:"remove", rules:[{t:"re", v:"^temp"}, {t:"str", v:"tags"}]},
            {payload:sample}, function(msg) {
                msg.payload.should.eql({id:7, name:"kitchen", data:{rh:40}});
            }, done);
    });

    it("matches full paths including array indexes", function(done) {
        var p = {items:[{id:1, v:"x"}, {id:2, v:"y"}], meta:{id:3}};
        run({target:"path", rules:[{t:"re", v:"^items\\[\\d+\\]\\.id$"}]}, {payload:p}, function(msg) {
            msg.payload.should.eql({items:[{id:1}, {id:2}]});
        }, done);
    });

    it("matches keys inside arrays of objects", function(done) {
        var p = {items:[{id:1, v:"x"}, {id:2, v:"y"}]};
        run({target:"key", rules:[{t:"str", v:"v"}]}, {payload:p}, function(msg) {
            msg.payload.should.eql({items:[{v:"x"}, {v:"y"}]});
        }, done);
    });

    it("matches values", function(done) {
        run({target:"value", rules:[{t:"str", v:"kitchen"}, {t:"re", v:"^4\\d$"}]},
            {payload:sample}, function(msg) {
                msg.payload.should.eql({name:"kitchen", data:{rh:40}});
            }, done);
    });

    it("supports ignore case", function(done) {
        run({target:"key", ignoreCase:true, rules:[{t:"str", v:"NAME"}, {t:"re", v:"^RH$"}]},
            {payload:sample}, function(msg) {
                msg.payload.should.eql({name:"kitchen", data:{rh:40}});
            }, done);
    });

    it("parses a JSON string payload", function(done) {
        run({target:"key", rules:[{t:"str", v:"name"}]}, {payload:JSON.stringify(sample)}, function(msg) {
            msg.payload.should.eql({name:"kitchen"});
        }, done);
    });

    it("uses a configured property", function(done) {
        run({property:"data.body", target:"key", rules:[{t:"str", v:"a"}]},
            {payload:"x", data:{body:{a:1, b:2}}}, function(msg) {
                msg.data.body.should.eql({a:1});
                msg.payload.should.equal("x");
            }, done);
    });

    it("sends an empty object when nothing matches", function(done) {
        run({target:"key", rules:[{t:"str", v:"nope"}]}, {payload:sample}, function(msg) {
            msg.payload.should.eql({});
        }, done);
    });

    it("drops the message when the result is empty and dropEmpty is set", function(done) {
        var flow = [{id:"n1", type:"jsonfilter", target:"key", dropEmpty:true, rules:[{t:"str", v:"nope"}], wires:[["n2"]]},
            {id:"n2", type:"helper"}];
        helper.load(testNode, flow, function() {
            var n1 = helper.getNode("n1");
            var n2 = helper.getNode("n2");
            n2.on("input", function() { done(new Error("message should have been dropped")); });
            n1.receive({payload:sample});
            setTimeout(done, 100);
        });
    });

    it("reports an error for a non-JSON payload", function(done) {
        var flow = [{id:"n1", type:"jsonfilter", rules:[{t:"str", v:"a"}]}];
        helper.load(testNode, flow, function() {
            var n1 = helper.getNode("n1");
            n1.receive({payload:"not json"});
            setTimeout(function() {
                try {
                    var logs = helper.log().args.filter(function(e) { return e[0].type === "jsonfilter"; });
                    logs.length.should.be.above(0);
                    logs[0][0].should.have.property("msg");
                    logs[0][0].msg.toString().should.match(/not valid JSON/);
                    done();
                } catch (err) { done(err); }
            }, 50);
        });
    });

    it("reports an invalid regex", function(done) {
        var flow = [{id:"n1", type:"jsonfilter", rules:[{t:"re", v:"(unclosed"}]}];
        helper.load(testNode, flow, function() {
            try {
                var logs = helper.log().args.filter(function(e) { return e[0].type === "jsonfilter"; });
                logs.length.should.be.above(0);
                logs[0][0].msg.toString().should.match(/Invalid regular expression/);
                done();
            } catch (err) { done(err); }
        });
    });
});
