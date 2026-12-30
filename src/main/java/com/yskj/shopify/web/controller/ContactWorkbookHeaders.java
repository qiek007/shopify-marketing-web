package com.yskj.shopify.web.controller;

import org.apache.poi.openxml4j.opc.OPCPackage;
import org.apache.poi.openxml4j.opc.PackageAccess;
import org.apache.poi.util.XMLHelper;
import org.apache.poi.xssf.eventusermodel.XSSFReader;
import org.springframework.web.multipart.MultipartFile;
import org.xml.sax.Attributes;
import org.xml.sax.InputSource;
import org.xml.sax.SAXException;
import org.xml.sax.helpers.DefaultHandler;

import java.io.InputStream;
import java.nio.file.Files;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/** Classifies only the first worksheet header. The core still validates every import. */
final class ContactWorkbookHeaders extends DefaultHandler {
    private static final Set<String> EXTENDED = Set.of("phone","phoneregion","smsconsent","smsconsentat",
            "smssource","smsevidenceref","手机号","短信订阅","customerid","sourceref","emailconsent");
    private final Set<Integer> references=new HashSet<>();
    private final StringBuilder text=new StringBuilder();
    private boolean dictionary, shared, reading, contacts;
    private int index, elements;

    static boolean hasContacts(MultipartFile file) throws Exception {
        // File-backed POI avoids inflating an entire workbook into memory.
        var temp=Files.createTempFile("contact-header-", ".xlsx");
        try {
            file.transferTo(temp);
            try (var pkg=OPCPackage.open(temp.toFile(),PackageAccess.READ)) {
                var reader=new XSSFReader(pkg);
                var handler=new ContactWorkbookHeaders();
                handler.scan(reader.getSheetsData().next());
                if (!handler.contacts && !handler.references.isEmpty()) {
                    handler.dictionary=true;
                    handler.scan(reader.getSharedStringsData());
                    if (!handler.contacts && !handler.references.isEmpty()) throw new SAXException("Invalid header");
                }
                return handler.contacts;
            }
        } finally {
            Files.deleteIfExists(temp);
        }
    }

    private static final class Finished extends SAXException {}

    private void scan(InputStream stream) throws Exception {
        try (stream) {
            if (stream==null) throw new SAXException("Missing strings");
            var parser=XMLHelper.newXMLReader();
            parser.setContentHandler(this);
            parser.parse(new InputSource(stream));
        } catch (Finished done) {
            // No customer rows are needed.
        }
    }

    @Override public void startElement(String uri,String name,String q,Attributes attrs) throws SAXException {
        if (++elements>200000) throw new SAXException("Header limit");
        if (name.equals(dictionary?"si":"c")) {
            text.setLength(0);
            shared="s".equals(attrs.getValue("t"));
        }
        if ("t".equals(name) || "v".equals(name)) reading=true;
    }

    @Override public void characters(char[] ch,int start,int length) throws SAXException {
        if (reading) {
            if (text.length()+length>32768) throw new SAXException("Invalid cell");
            text.append(ch,start,length);
        }
    }

    @Override public void endElement(String uri,String name,String q) throws SAXException {
        if ("t".equals(name) || "v".equals(name)) reading=false;
        if (!dictionary && "row".equals(name)) throw new Finished();
        if (!name.equals(dictionary?"si":"c")) return;
        String value=text.toString().strip().toLowerCase(Locale.ROOT);
        if (!dictionary && shared && !value.isEmpty()) references.add(Integer.parseInt(value));
        else if ((!dictionary || references.remove(index++)) && EXTENDED.contains(value)) contacts=true;
        if (contacts || dictionary && references.isEmpty()) throw new Finished();
    }
}
