/*
   Licensed to the Apache Software Foundation (ASF) under one or more
   contributor license agreements.  See the NOTICE file distributed with
   this work for additional information regarding copyright ownership.
   The ASF licenses this file to You under the Apache License, Version 2.0
   (the "License"); you may not use this file except in compliance with
   the License.  You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
*/
var showControllersOnly = false;
var seriesFilter = "";
var filtersOnlySampleSeries = true;

/*
 * Add header in statistics table to group metrics by category
 * format
 *
 */
function summaryTableHeader(header) {
    var newRow = header.insertRow(-1);
    newRow.className = "tablesorter-no-sort";
    var cell = document.createElement('th');
    cell.setAttribute("data-sorter", false);
    cell.colSpan = 1;
    cell.innerHTML = "Requests";
    newRow.appendChild(cell);

    cell = document.createElement('th');
    cell.setAttribute("data-sorter", false);
    cell.colSpan = 3;
    cell.innerHTML = "Executions";
    newRow.appendChild(cell);

    cell = document.createElement('th');
    cell.setAttribute("data-sorter", false);
    cell.colSpan = 7;
    cell.innerHTML = "Response Times (ms)";
    newRow.appendChild(cell);

    cell = document.createElement('th');
    cell.setAttribute("data-sorter", false);
    cell.colSpan = 1;
    cell.innerHTML = "Throughput";
    newRow.appendChild(cell);

    cell = document.createElement('th');
    cell.setAttribute("data-sorter", false);
    cell.colSpan = 2;
    cell.innerHTML = "Network (KB/sec)";
    newRow.appendChild(cell);
}

/*
 * Populates the table identified by id parameter with the specified data and
 * format
 *
 */
function createTable(table, info, formatter, defaultSorts, seriesIndex, headerCreator) {
    var tableRef = table[0];

    // Create header and populate it with data.titles array
    var header = tableRef.createTHead();

    // Call callback is available
    if(headerCreator) {
        headerCreator(header);
    }

    var newRow = header.insertRow(-1);
    for (var index = 0; index < info.titles.length; index++) {
        var cell = document.createElement('th');
        cell.innerHTML = info.titles[index];
        newRow.appendChild(cell);
    }

    var tBody;

    // Create overall body if defined
    if(info.overall){
        tBody = document.createElement('tbody');
        tBody.className = "tablesorter-no-sort";
        tableRef.appendChild(tBody);
        var newRow = tBody.insertRow(-1);
        var data = info.overall.data;
        for(var index=0;index < data.length; index++){
            var cell = newRow.insertCell(-1);
            cell.innerHTML = formatter ? formatter(index, data[index]): data[index];
        }
    }

    // Create regular body
    tBody = document.createElement('tbody');
    tableRef.appendChild(tBody);

    var regexp;
    if(seriesFilter) {
        regexp = new RegExp(seriesFilter, 'i');
    }
    // Populate body with data.items array
    for(var index=0; index < info.items.length; index++){
        var item = info.items[index];
        if((!regexp || filtersOnlySampleSeries && !info.supportsControllersDiscrimination || regexp.test(item.data[seriesIndex]))
                &&
                (!showControllersOnly || !info.supportsControllersDiscrimination || item.isController)){
            if(item.data.length > 0) {
                var newRow = tBody.insertRow(-1);
                for(var col=0; col < item.data.length; col++){
                    var cell = newRow.insertCell(-1);
                    cell.innerHTML = formatter ? formatter(col, item.data[col]) : item.data[col];
                }
            }
        }
    }

    // Add support of columns sort
    table.tablesorter({sortList : defaultSorts});
}

$(document).ready(function() {

    // Customize table sorter default options
    $.extend( $.tablesorter.defaults, {
        theme: 'blue',
        cssInfoBlock: "tablesorter-no-sort",
        widthFixed: true,
        widgets: ['zebra']
    });

    var data = {"OkPercent": 99.79720246848916, "KoPercent": 0.20279753151084162};
    var dataset = [
        {
            "label" : "FAIL",
            "data" : data.KoPercent,
            "color" : "#FF6347"
        },
        {
            "label" : "PASS",
            "data" : data.OkPercent,
            "color" : "#9ACD32"
        }];
    $.plot($("#flot-requests-summary"), dataset, {
        series : {
            pie : {
                show : true,
                radius : 1,
                label : {
                    show : true,
                    radius : 3 / 4,
                    formatter : function(label, series) {
                        return '<div style="font-size:8pt;text-align:center;padding:2px;color:white;">'
                            + label
                            + '<br/>'
                            + Math.round10(series.percent, -2)
                            + '%</div>';
                    },
                    background : {
                        opacity : 0.5,
                        color : '#000'
                    }
                }
            }
        },
        legend : {
            show : true
        }
    });

    // Creates APDEX table
    createTable($("#apdexTable"), {"supportsControllersDiscrimination": true, "overall": {"data": [0.5672790883512292, 500, 1500, "Total"], "isController": false}, "titles": ["Apdex", "T (Toleration threshold)", "F (Frustration threshold)", "Label"], "items": [{"data": [0.0, 500, 1500, "CheckClaimsAllowed - AFO"], "isController": false}, {"data": [0.6731192949323261, 500, 1500, "SearchAFOCases"], "isController": false}, {"data": [0.5007926442612556, 500, 1500, "Token_AFOKhulisa- processClaim"], "isController": false}, {"data": [1.0, 500, 1500, "GetCaseNumbers"], "isController": false}, {"data": [0.46638576190176717, 500, 1500, "token-AFC"], "isController": false}, {"data": [0.0, 500, 1500, "Claims/Search - AFO"], "isController": false}, {"data": [0.004820457706410418, 500, 1500, "CheckClaimsAllowed - AFC"], "isController": false}, {"data": [0.5006305170239597, 500, 1500, "Token_AFOKhulisa- checkclaimsAllowed"], "isController": false}, {"data": [0.0, 500, 1500, "AFO/ProcessClaim"], "isController": false}, {"data": [0.9928262857503232, 500, 1500, "Claims/Search - AFC"], "isController": false}, {"data": [0.4651272384542884, 500, 1500, "Token_AFOKhulisa_search"], "isController": false}, {"data": [0.9885236027010748, 500, 1500, "Save Claim - AFC"], "isController": false}]}, function(index, item){
        switch(index){
            case 0:
                item = item.toFixed(3);
                break;
            case 1:
            case 2:
                item = formatDuration(item);
                break;
        }
        return item;
    }, [[0, 0]], 3);

    // Create statistics table
    createTable($("#statisticsTable"), {"supportsControllersDiscrimination": true, "overall": {"data": ["Total", 148917, 302, 0.20279753151084162, 3659.638033266853, 22, 76337, 1150.0, 15001.800000000003, 20468.800000000003, 37687.82000000003, 33.02349345570811, 37.94102164936014, 121.52955328322274], "isController": false}, "titles": ["Label", "#Samples", "FAIL", "Error %", "Average", "Min", "Max", "Median", "90th pct", "95th pct", "99th pct", "Transactions/s", "Received", "Sent"], "items": [{"data": ["CheckClaimsAllowed - AFO", 3167, 1, 0.031575623618566466, 16180.859488474931, 1891, 76337, 16392.0, 25014.800000000007, 29994.0, 44199.44000000003, 0.7031714876950541, 0.25209990816251765, 2.815356174495657], "isController": false}, {"data": ["SearchAFOCases", 3177, 0, 0.0, 1869.99370475291, 23, 29356, 66.0, 6350.200000000001, 7435.799999999999, 10335.959999999986, 0.7066414734264327, 0.5595168144999405, 1.0596472540906579], "isController": false}, {"data": ["Token_AFOKhulisa- processClaim", 3154, 0, 0.0, 799.5459733671536, 439, 1733, 801.0, 972.0, 1088.0, 1374.0, 0.7023569710376845, 1.7402703642881097, 0.36283870867083506], "isController": false}, {"data": ["GetCaseNumbers", 40, 0, 0.0, 262.1499999999999, 211, 500, 245.5, 304.09999999999997, 488.4999999999992, 500.0, 0.04485079262563268, 0.021461805065000013, 0.16521209939832662], "isController": false}, {"data": ["token-AFC", 31802, 1, 0.0031444563235016668, 1302.408433431865, 704, 2739, 1322.0, 1462.0, 1542.0, 1736.0, 7.063913512927592, 17.494014419542196, 3.7475199854671337], "isController": false}, {"data": ["Claims/Search - AFO", 3180, 0, 0.0, 5729.407232704406, 1865, 35640, 5347.5, 8241.7, 9436.9, 13279.440000000004, 0.7060862637578578, 3.8200109926307246, 1.0144495426148596], "isController": false}, {"data": ["CheckClaimsAllowed - AFC", 31636, 3, 0.009482867619168037, 12282.76627892284, 68, 70904, 12562.5, 20026.500000000007, 26601.25000000001, 39950.550000000076, 7.020918724809769, 3.0921685920689987, 28.947573106875268], "isController": false}, {"data": ["Token_AFOKhulisa- checkclaimsAllowed", 3172, 0, 0.0, 772.0583228247167, 420, 1866, 787.0, 930.0, 1018.0499999999997, 1221.3199999999997, 0.7054540359554711, 1.767079689673616, 0.36443865724652746], "isController": false}, {"data": ["AFO/ProcessClaim", 3150, 39, 1.2380952380952381, 5776.471746031749, 1918, 37688, 5438.5, 8273.6, 9326.599999999999, 12983.799999999996, 0.7011837539953562, 0.1458197438403233, 5.46906589788917], "isController": false}, {"data": ["Claims/Search - AFC", 31713, 113, 0.35632075174218775, 142.13729385425594, 22, 8431, 120.0, 175.0, 203.0, 352.0, 7.049496745556803, 3.5549750969408613, 11.82919730650951], "isController": false}, {"data": ["Token_AFOKhulisa_search", 3183, 0, 0.0, 1307.067546339934, 953, 2526, 1325.0, 1459.6, 1549.0, 1748.3199999999997, 0.7071849816394071, 1.7615048243907276, 0.3653328664914515], "isController": false}, {"data": ["Save Claim - AFC", 31543, 145, 0.4596899470563992, 245.22581872364728, 29, 15704, 199.0, 279.0, 324.0, 679.0, 7.017527466757792, 3.8242807979169893, 65.8222110977793], "isController": false}]}, function(index, item){
        switch(index){
            // Errors pct
            case 3:
                item = item.toFixed(2) + '%';
                break;
            // Mean
            case 4:
            // Mean
            case 7:
            // Median
            case 8:
            // Percentile 1
            case 9:
            // Percentile 2
            case 10:
            // Percentile 3
            case 11:
            // Throughput
            case 12:
            // Kbytes/s
            case 13:
            // Sent Kbytes/s
                item = item.toFixed(2);
                break;
        }
        return item;
    }, [[0, 0]], 0, summaryTableHeader);

    // Create error table
    createTable($("#errorsTable"), {"supportsControllersDiscrimination": false, "titles": ["Type of error", "Number of errors", "% in errors", "% in all samples"], "items": [{"data": ["502/Bad Gateway", 1, 0.33112582781456956, 6.715150050027868E-4], "isController": false}, {"data": ["500/Internal Server Error", 233, 77.1523178807947, 0.15646299616564932], "isController": false}, {"data": ["422/Unprocessable Entity", 62, 20.52980132450331, 0.04163393031017278], "isController": false}, {"data": ["401/Unauthorized", 6, 1.9867549668874172, 0.004029090030016721], "isController": false}]}, function(index, item){
        switch(index){
            case 2:
            case 3:
                item = item.toFixed(2) + '%';
                break;
        }
        return item;
    }, [[1, 1]]);

        // Create top5 errors by sampler
    createTable($("#top5ErrorsBySamplerTable"), {"supportsControllersDiscrimination": false, "overall": {"data": ["Total", 148917, 302, "500/Internal Server Error", 233, "422/Unprocessable Entity", 62, "401/Unauthorized", 6, "502/Bad Gateway", 1, "", ""], "isController": false}, "titles": ["Sample", "#Samples", "#Errors", "Error", "#Errors", "Error", "#Errors", "Error", "#Errors", "Error", "#Errors", "Error", "#Errors"], "items": [{"data": ["CheckClaimsAllowed - AFO", 3167, 1, "401/Unauthorized", 1, "", "", "", "", "", "", "", ""], "isController": false}, {"data": [], "isController": false}, {"data": [], "isController": false}, {"data": [], "isController": false}, {"data": ["token-AFC", 31802, 1, "502/Bad Gateway", 1, "", "", "", "", "", "", "", ""], "isController": false}, {"data": [], "isController": false}, {"data": ["CheckClaimsAllowed - AFC", 31636, 3, "401/Unauthorized", 3, "", "", "", "", "", "", "", ""], "isController": false}, {"data": [], "isController": false}, {"data": ["AFO/ProcessClaim", 3150, 39, "500/Internal Server Error", 39, "", "", "", "", "", "", "", ""], "isController": false}, {"data": ["Claims/Search - AFC", 31713, 113, "500/Internal Server Error", 112, "401/Unauthorized", 1, "", "", "", "", "", ""], "isController": false}, {"data": [], "isController": false}, {"data": ["Save Claim - AFC", 31543, 145, "500/Internal Server Error", 82, "422/Unprocessable Entity", 62, "401/Unauthorized", 1, "", "", "", ""], "isController": false}]}, function(index, item){
        return item;
    }, [[0, 0]], 0);

});
