/* Sona3 v6.2.0 — declarative owner for former inline HTML events. */
(function sona3DeclarativeEvents(){
  "use strict";
  if(window.__SONA3_DECLARATIVE_EVENTS_V620__) return;
  window.__SONA3_DECLARATIVE_EVENTS_V620__ = true;

  var handlers = Object.freeze({
    h001: function(event){
      if(event.key==='Enter')document.getElementById('loginPassword').focus()
    },
    h002: function(event){
      if(event.key==='Enter')login()
    },
    h003: function(event){
      toggleLoginPassword()
    },
    h004: function(event){
      login()
    },
    h005: function(event){
      installApp()
    },
    h006: function(event){
      closePasswordModal()
    },
    h007: function(event){
      confirmPasswordModal()
    },
    h008: function(event){
      closeNotificationModal()
    },
    h009: function(event){
      openGalleryUpload('editImage1', event)
    },
    h010: function(event){
      handleZoneDragOver(event,'editUploadZone1')
    },
    h011: function(event){
      handleZoneDragLeave('editUploadZone1')
    },
    h012: function(event){
      handleZoneDrop(event,'editImage1','editUploadZone1','editPreview1')
    },
    h013: function(event){
      openCameraUpload('editImage1', event)
    },
    h014: function(event){
      editExistingUploadImage(event,'editImage1')
    },
    h015: function(event){
      clearUploadZone(event,'editImage1','editUploadZone1','editPreview1','editPlaceholder1','editPreviewWrap1')
    },
    h016: function(event){
      openGalleryUpload('editImage2', event)
    },
    h017: function(event){
      handleZoneDragOver(event,'editUploadZone2')
    },
    h018: function(event){
      handleZoneDragLeave('editUploadZone2')
    },
    h019: function(event){
      handleZoneDrop(event,'editImage2','editUploadZone2','editPreview2')
    },
    h020: function(event){
      openCameraUpload('editImage2', event)
    },
    h021: function(event){
      editExistingUploadImage(event,'editImage2')
    },
    h022: function(event){
      clearUploadZone(event,'editImage2','editUploadZone2','editPreview2','editPlaceholder2','editPreviewWrap2')
    },
    h023: function(event){
      closeEditModal()
    },
    h024: function(event){
      saveEdit()
    },
    h025: function(event){
      this.style.background='rgba(255,255,255,.28)'
    },
    h026: function(event){
      this.style.background='rgba(255,255,255,.18)'
    },
    h027: function(event){
      performSearch()
    },
    h028: function(event){
      exportSearchCSV()
    },
    h029: function(event){
      openGalleryUpload('image1', event)
    },
    h030: function(event){
      handleZoneDragOver(event,'uploadZone1')
    },
    h031: function(event){
      handleZoneDragLeave('uploadZone1')
    },
    h032: function(event){
      handleZoneDrop(event,'image1','uploadZone1','preview1')
    },
    h033: function(event){
      openCameraUpload('image1', event)
    },
    h034: function(event){
      editExistingUploadImage(event,'image1')
    },
    h035: function(event){
      clearUploadZone(event,'image1','uploadZone1','preview1','placeholder1','previewWrap1')
    },
    h036: function(event){
      openGalleryUpload('image2', event)
    },
    h037: function(event){
      handleZoneDragOver(event,'uploadZone2')
    },
    h038: function(event){
      handleZoneDragLeave('uploadZone2')
    },
    h039: function(event){
      handleZoneDrop(event,'image2','uploadZone2','preview2')
    },
    h040: function(event){
      openCameraUpload('image2', event)
    },
    h041: function(event){
      editExistingUploadImage(event,'image2')
    },
    h042: function(event){
      clearUploadZone(event,'image2','uploadZone2','preview2','placeholder2','previewWrap2')
    },
    h043: function(event){
      submitForm()
    },
    h044: function(event){
      switchManageMode('browse')
    },
    h045: function(event){
      switchManageMode('stats')
    },
    h046: function(event){
      switchManageMode('incomplete')
    },
    h047: function(event){
      loadRegionCases()
    },
    h048: function(event){
      clearManageFilters()
    },
    h049: function(event){
      exportManageCSV()
    },
    h050: function(event){
      exportManageExcel()
    },
    h051: function(event){
      previewManagePDF()
    },
    h052: function(event){
      exportAllCSV()
    },
    h053: function(event){
      exportAllExcel()
    },
    h054: function(event){
      exportMissingDataCSV()
    },
    h055: function(event){
      exportMissingDataExcel()
    },
    h056: function(event){
      renderIncompleteCases()
    },
    h057: function(event){
      renderIncompleteCases()
    },
    h058: function(event){
      exportIncompleteCSV()
    },
    h059: function(event){
      exportIncompleteExcel()
    },
    h060: function(event){
      switchExtractMainTab('data')
    },
    h061: function(event){
      switchExtractMainTab('images')
    },
    h062: function(event){
      renderDataExportList()
    },
    h063: function(event){
      onExtractionRegionChangedV610('data')
    },
    h064: function(event){
      selectVisibleDataExport(true)
    },
    h065: function(event){
      selectVisibleDataExport(false)
    },
    h066: function(event){
      toggleExtractBox('exportTemplatesBody', this)
    },
    h067: function(event){
      applyExportTemplateFromSelect()
    },
    h068: function(event){
      saveExportTemplate()
    },
    h069: function(event){
      deleteExportTemplate()
    },
    h070: function(event){
      toggleExtractBox('exportFieldsBody', this)
    },
    h071: function(event){
      exportSelectedCasesCSV()
    },
    h072: function(event){
      exportSelectedCasesExcel()
    },
    h073: function(event){
      exportSelectedCasesPDF()
    },
    h074: function(event){
      renderImageExportList()
    },
    h075: function(event){
      onExtractionRegionChangedV610('image')
    },
    h076: function(event){
      selectVisibleImageExport(true)
    },
    h077: function(event){
      selectVisibleImageExport(false)
    },
    h078: function(event){
      setImageExportMode('zip')
    },
    h079: function(event){
      setImageExportMode('print')
    },
    h080: function(event){
      exportCardsZip()
    },
    h081: function(event){
      setCardsA4PrintMode('single')
    },
    h082: function(event){
      setCardsA4PrintMode('duplex')
    },
    h083: function(event){
      updateCardsPerPageHint()
    },
    h084: function(event){
      previewCardsPrint()
    },
    h085: function(event){
      printCardsA4()
    },
    h086: function(event){
      switchDeliveryTab('manage')
    },
    h087: function(event){
      switchDeliveryTab('review')
    },
    h088: function(event){
      switchDeliveryTab('print')
    },
    h089: function(event){
      switchDeliveryTab('direct')
    },
    h090: function(event){
      handleDeliveryManageToggle(this)
    },
    h091: function(event){
      openDeliveryFromSelect('dtSavedSelect')
    },
    h092: function(event){
      openDeliveryFromSelect('dtSavedSelect')
    },
    h093: function(event){
      resetDeliveryBuilder()
    },
    h094: function(event){
      renderDeliveryCandidates()
    },
    h095: function(event){
      renderDeliveryCandidates()
    },
    h096: function(event){
      setDeliveryCandidateChecks(true)
    },
    h097: function(event){
      setDeliveryCandidateChecks(false)
    },
    h098: function(event){
      addCheckedDeliveryCases()
    },
    h099: function(event){
      clearDeliverySelection()
    },
    h100: function(event){
      saveDeliveryCampaign()
    },
    h101: function(event){
      openDeliveryFromSelect('dtReviewCampaign'); renderDeliveryReviewList();
    },
    h102: function(event){
      renderDeliveryReviewList()
    },
    h103: function(event){
      renderDeliveryReviewList()
    },
    h104: function(event){
      markDeliveryAllReceived()
    },
    h105: function(event){
      markDeliveryAllPostponed()
    },
    h106: function(event){
      markDeliveryAllNotReceived()
    },
    h107: function(event){
      applyDeliveryBulkToVisible()
    },
    h108: function(event){
      openDeliveryFromSelect('dtPrintCampaign'); renderDeliveryPrintPreview();
    },
    h109: function(event){
      renderDeliveryPrintPreview()
    },
    h110: function(event){
      openDeliveryFieldsModal()
    },
    h111: function(event){
      renderDeliveryPrintPreview()
    },
    h112: function(event){
      printDeliveryReport()
    },
    h113: function(event){
      exportDeliveryExcel()
    },
    h114: function(event){
      exportDeliveryCSV()
    },
    h115: function(event){
      openDeliveryFromSelect('dtDirectCampaign'); renderDeliveryDirectList();
    },
    h116: function(event){
      renderDeliveryDirectList()
    },
    h117: function(event){
      renderDeliveryDirectList()
    },
    h118: function(event){
      closeDeliveryFieldsModal()
    },
    h119: function(event){
      closeDeliveryFieldsModal(); renderDeliveryPrintPreview();
    },
    h120: function(event){
      openSettingsSection('notifications')
    },
    h121: function(event){
      switchSettingsSection('users', this)
    },
    h122: function(event){
      switchSettingsSection('notifications', this)
    },
    h123: function(event){
      switchSettingsSection('passwords', this)
    },
    h124: function(event){
      switchSettingsSection('logs', this)
    },
    h125: function(event){
      switchSettingsSection('regions', this)
    },
    h126: function(event){
      switchSettingsSection('design', this)
    },
    h127: function(event){
      loadUsersForSettings()
    },
    h128: function(event){
      resetUserForm()
    },
    h129: function(event){
      hideUserForm()
    },
    h130: function(event){
      applyRolePreset()
    },
    h131: function(event){
      updateUserAllowedRegionsVisibility()
    },
    h132: function(event){
      renderUserAllowedRegionsPicker()
    },
    h133: function(event){
      selectVisibleUserRegions()
    },
    h134: function(event){
      clearUserAllowedRegions()
    },
    h135: function(event){
      saveUserFromSettings()
    },
    h136: function(event){
      loadAllNotificationsForCenter()
    },
    h137: function(event){
      resetNotificationForm()
    },
    h138: function(event){
      saveNotificationFromCenter()
    },
    h139: function(event){
      loadPasswordSettingsForm()
    },
    h140: function(event){
      savePasswordSettings()
    },
    h141: function(event){
      loadLogsForSettings()
    },
    h142: function(event){
      renderLogsList()
    },
    h143: function(event){
      renderLogsList()
    },
    h144: function(event){
      loadRegionsForSettings()
    },
    h145: function(event){
      resetRegionForm()
    },
    h146: function(event){
      hideRegionForm()
    },
    h147: function(event){
      saveRegionFromSettings()
    },
    h148: function(event){
      previewDesignSettings()
    },
    h149: function(event){
      if(window.v481ApplyCompactHeaderSettings){window.v481ApplyCompactHeaderSettings();}
    },
    h150: function(event){
      if(window.v481ApplyCompactHeaderSettings){window.v481ApplyCompactHeaderSettings();}
    },
    h151: function(event){
      resetDesignSettingsForm()
    },
    h152: function(event){
      saveDesignSettings()
    }
  });

  function dispatch(event){
    var attribute = "data-sona3-on" + event.type;
    var target = event.target && event.target.closest ? event.target.closest("[" + attribute + "]") : null;
    if(!target) return;
    var handler = handlers[target.getAttribute(attribute)];
    if(typeof handler !== "function") return;
    var result = handler.call(target, event);
    if(result === false){
      event.preventDefault();
      event.stopPropagation();
    }
  }

  ["change","click","dragleave","dragover","drop","input","keydown","mouseout","mouseover","toggle"].forEach(function(eventName){
    document.addEventListener(eventName, dispatch, true);
  });
})();
